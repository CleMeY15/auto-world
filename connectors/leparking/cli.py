"""One serial HTTP collector and its offline archive importer."""

import argparse
import json
import random
import time
from contextlib import closing
from pathlib import Path
from uuid import UUID, uuid4

import psycopg2
from curl_cffi.requests.exceptions import ConnectionError, Timeout
from scrapling.engines._browsers._types import GetRequestParams
from scrapling.fetchers import Fetcher

import archive
import storage
from parser import CHALLENGE, NextPage, parse, result_url


def fetch(url, form=False):
    result_url(url)
    options: GetRequestParams = {
        "timeout": 30,
        "retries": 1,
        "follow_redirects": False,
        "impersonate": None,
        "stealthy_headers": False,
        "proxies": {"all": ""},
        "headers": {"User-Agent": "AutoWorld/1.0", "Accept": "text/html"},
    }
    if form:
        base, _, page = url.partition("?page=")
        query = base.rsplit("/", 1)[1].removesuffix(".html").replace("-", " ")
        context = {
            "tab_id": "t0",
            "cur_page": int(page),
            "query": query,
            "cur_trie": "default",
            "critere": {},
        }
        return Fetcher.post(
            "https://www.leparking.fr/",
            data={
                "reload": "1",
                "ajax": json.dumps(context),
                "tab": json.dumps({"t0": context}),
            },
            **options,
        )
    return Fetcher.get(url, **options)


def process(db, record, body):
    status = record["http_status"]
    rows = []
    rejected = 0
    following = None
    outcome = "ok"
    if status in (403, 429) or CHALLENGE.search(body):
        outcome = "blocked"
    elif 500 <= status < 600:
        outcome = "server_error"
    elif status != 200:
        outcome = "http_error"
    else:
        try:
            rows, rejected, following = parse(body, result_url(record["url"]))
        except ValueError as exc:
            outcome = (
                str(exc)
                if str(exc) in {"blocked", "pagination_mismatch"}
                else "unrecognized_page"
            )
    rows = rows[: record["remaining"]]
    try:
        storage.save(db, record, rows, rejected)
    except storage.QuotaExceeded:
        storage.save(db, record, [], rejected)
        return "quota_exceeded", 0, None
    return outcome, len(rows), following


def collect(db, args, root, run):
    budget = args.max_listings
    visited: set[str] = set()
    partial = False
    for seed in args.url:
        target = NextPage(seed)
        while target:
            url = target.url
            if url in visited:
                partial = True
                break
            visited.add(url)
            for attempt in range(3):
                time.sleep(args.delay + random.uniform(0, 0.5))
                try:
                    page = fetch(url, target.via_form)
                except (ConnectionError, Timeout):
                    if attempt == 2:
                        return "network_error"
                    continue
                body = bytes(page.body)
                record = archive.capture(
                    root, run, body, url, page.status, budget, target.via_form
                )
                outcome, imported, following = process(db, record, body)
                if outcome == "server_error" and attempt < 2:
                    continue
                if outcome != "ok":
                    return outcome
                budget -= imported
                if budget == 0:
                    return "limit_reached"
                if following == "unsupported_pagination":
                    partial = True
                    following = None
                target = following
                break
    return "partial_pagination" if partial else "complete"


def replay(db, root, run, budget):
    records = sorted(
        (
            r
            for path in root.glob("*.json")
            if (r := json.loads(path.read_bytes())).get("run_id") == run
        ),
        key=lambda r: (r["observed_at"], r["id"]),
    )
    if not records:
        raise ValueError("archive_run_missing")
    storage.start(db, run, records[0]["observed_at"])
    last = "complete"
    for r in records:
        body = archive.read_body(root, r["sha256"])
        last, count, _ = process(
            db, dict(r, remaining=min(r["remaining"], budget)), body
        )
        budget -= count
        if last not in {"ok", "server_error"}:
            break
        if not budget:
            last = "limit_reached"
            break
    return "archive_imported" if last == "ok" else last


def check_declaration():
    registry_file = (
        Path(__file__).resolve().parents[2]
        / "packages/source-registry/data/src_leparking_fr.json"
    )
    registry = json.loads(registry_file.read_bytes())
    # This manual pilot is tied to the exact declared genesis revision.
    [head] = registry["revisions"]
    if (
        registry["sourceId"] != storage.SOURCE
        or head["revision"] != 1
        or head["state"] != "disabled"
        or head["configuration"]["legalStatus"] != "licensed_partner"
        or head["event"]["reasonRef"] != "reason_ads4all_owner_declaration_20261202"
    ):
        raise ValueError("registry_changed")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--service", required=True)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("status")
    for command in ("collect", "import-archive"):
        sub = commands.add_parser(command)
        sub.add_argument("--archive", required=True)
        sub.add_argument("--retention-days", type=int, default=30)
        sub.add_argument("--max-listings", type=int, default=5000)
        if command == "collect":
            sub.add_argument("--url", type=result_url, action="append", required=True)
            sub.add_argument("--delay", type=float, default=1.5)
        else:
            sub.add_argument("--run", required=True, type=UUID)
    args = parser.parse_args()
    if args.command != "status" and not (
        1 <= args.max_listings <= storage.LIMIT
        and 1 <= args.retention_days <= 3650
        and 1 <= getattr(args, "delay", 1) <= 300
    ):
        parser.error("invalid_bounds")
    with closing(
        psycopg2.connect(
            service=args.service,
            connect_timeout=8,
            options="-c search_path=aw_leparking,pg_catalog",
        )
    ) as db:
        if args.command == "status":
            print(json.dumps(storage.status(db), default=str))
            return 0
        check_declaration()
        with db, db.cursor() as cur:
            cur.execute("SELECT pg_try_advisory_lock(211,0)")
            if not cur.fetchone()[0]:
                raise ValueError("collector_busy")
        root = archive.archive_root(args.archive)
        archive.prune(root, args.retention_days)
        if args.command == "import-archive":
            run = str(args.run)
            outcome = replay(db, root, run, args.max_listings)
        else:
            run = str(uuid4())
            storage.start(db, run, archive.now())
            try:
                outcome = collect(db, args, root, run)
            except BaseException:
                storage.finish(db, run, "interrupted")
                raise
        storage.finish(db, run, outcome)
        print(json.dumps({"run": run, "status": outcome}))
        return 0 if outcome in {"complete", "limit_reached", "archive_imported"} else 2


if __name__ == "__main__":
    raise SystemExit(main())
