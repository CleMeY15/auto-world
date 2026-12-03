"""One serial HTTP collector and its offline archive importer."""

import argparse
import json
import random
import time
from contextlib import closing
from pathlib import Path
from uuid import UUID, uuid4

import psycopg2
from curl_cffi.requests.exceptions import (
    ChunkedEncodingError,
    ConnectionError,
    IncompleteRead,
    SSLError,
    Timeout,
)
from scrapling.engines._browsers._types import GetRequestParams
from scrapling.fetchers import Fetcher

import archive
import segments
import storage
import taxonomy
from parser import CHALLENGE, NextPage, parse, result_url


def seed_url(url):
    base = result_url(url)
    if "?" in base:
        raise ValueError("first_page_required")
    return base


def fetch(url, form=None):
    if url not in (segments.ROOT, segments.INDEX) and not taxonomy.MODEL_URL.fullmatch(
        url
    ):
        url = result_url(url)
    options: GetRequestParams = {
        "timeout": 30,
        "retries": 1,
        "follow_redirects": False,
        "impersonate": None,
        "stealthy_headers": False,
        "proxies": {"all": ""},
        "headers": {"User-Agent": "AutoWorld/1.0", "Accept": "text/html"},
    }
    if form is not None:
        return Fetcher.post("https://www.leparking.fr/", data=form, **options)
    return Fetcher.get(url, **options)


class RequestFailure(Exception):
    pass


def response_error(status, body):
    if status in (403, 429) or (status != 200 and CHALLENGE.search(body)):
        return "blocked"
    if 500 <= status < 600:
        return "server_error"
    if status != 200:
        return "http_error"
    return None


def request_page(db, root, run, url, form, budget, delay, attempts=3):
    for attempt in range(attempts):
        time.sleep(delay + random.uniform(0, 0.5))
        try:
            response = fetch(url, form)
        except SSLError:
            error, status, body = "tls_error", 0, b""
        except (ConnectionError, Timeout, ChunkedEncodingError, IncompleteRead):
            error, status, body = "network_error", 0, b""
        else:
            body, status = bytes(response.body), response.status
            error = response_error(status, body)
        record = archive.capture(
            root,
            run,
            body,
            url,
            status,
            budget,
            form is not None,
            error if status == 0 else None,
        )
        if not error:
            return body, record
        storage.save(db, record, [], 0)
        if error not in {"network_error", "server_error"} or attempt + 1 == attempts:
            raise RequestFailure(error)


def process(db, record, body, run_ids=None, search_ids=None, hashes=None):
    rows = []
    rejected = 0
    following = None
    error = record.get("transport_error") or response_error(record["http_status"], body)
    if error:
        storage.save(db, record, [], 0)
        return error, 0, None
    outcome = "ok"
    if hashes is not None and record["sha256"] in hashes:
        outcome = "repeated_page"
    else:
        try:
            rows, rejected, following = parse(body, result_url(record["url"]))
        except ValueError as exc:
            outcome = (
                str(exc)
                if str(exc) in {"blocked", "pagination_mismatch", "repeated_page"}
                else "unrecognized_page"
            )
    if outcome == "ok" and search_ids is not None:
        keys = {row.source_listing_id for row in rows}
        if "?page=" in result_url(record["url"]) and not keys - search_ids:
            outcome = "repeated_page"
        search_ids.update(keys)
        hashes.add(record["sha256"])
    if run_ids is not None:
        rows = [row for row in rows if row.source_listing_id not in run_ids]
    rows = rows[: record["remaining"]]
    try:
        storage.save(db, record, rows, rejected)
    except storage.QuotaExceeded:
        storage.save(db, record, [], rejected)
        return "quota_exceeded", 0, None
    if run_ids is not None:
        run_ids.update(row.source_listing_id for row in rows)
    return outcome, len(rows), following


def collect(db, args, root, run):
    budget = args.max_listings
    run_ids: set[str] = set()
    partial = None
    for seed in dict.fromkeys(map(seed_url, args.url)):
        target: NextPage | None = NextPage(seed)
        hashes: set[str] = set()
        search_ids: set[str] = set()
        pages = 0
        while target:
            if pages >= getattr(args, "max_pages", 500):
                partial = partial or "page_limit_reached"
                break
            pages += 1
            url = target.url
            try:
                body, record = request_page(
                    db, root, run, url, target.form, budget, args.delay
                )
            except RequestFailure as exc:
                return str(exc)
            outcome, imported, following = process(
                db, record, body, run_ids, search_ids, hashes
            )
            if outcome == "repeated_page":
                partial = outcome
                target = None
                break
            if outcome != "ok":
                return outcome
            budget -= imported
            if budget == 0:
                return partial or "limit_reached"
            if following == "unsupported_pagination":
                partial = partial or "partial_pagination"
                following = None
            target = following
    return partial or "complete"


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
    if any(r["url"] == segments.ROOT for r in records):
        raise ValueError("segmented_run_resume_with_collect_segments")
    storage.start(db, run, records[0]["observed_at"])
    last = "complete"
    run_ids: set[str] = set()
    searches: dict[str, tuple[set[str], set[str]]] = {}
    repeated = False
    for r in records:
        ids, hashes = searches.setdefault(r["url"].partition("?")[0], (set(), set()))
        body = archive.read_body(root, r["sha256"])
        last, count, _ = process(
            db,
            dict(r, remaining=min(r["remaining"], budget)),
            body,
            run_ids,
            ids,
            hashes,
        )
        budget -= count
        if last == "repeated_page":
            repeated = True
            continue
        if last not in {"ok", "server_error", "network_error"}:
            break
        if not budget:
            last = "limit_reached"
            break
    if repeated and last in {"ok", "repeated_page", "limit_reached"}:
        return "repeated_page"
    return "archive_imported" if last == "ok" else last


def segmented(db, args, root, run):
    record = None

    def request(form=None, url=segments.ROOT, remaining=0):
        nonlocal record
        body, record = request_page(db, root, run, url, form, remaining, 1.5)
        return body, record

    def discovery_page(url):
        body, receipt = request(url=url)
        storage.save(db, receipt, [], 0)
        return body

    def probe(form):
        ctx = json.loads(form["ajax"])
        criteria = ctx["critere"]
        brand = criteria["id_marque"][0]
        country = criteria.get("id_pays", ["all"])[0]
        years = ctx["sliders"]["millesime"]
        url = (
            segments.ROOT
            + f"plan-{brand}-{country}-{years.get('cur_min') or 0}-{years.get('cur_max') or 0}.html"
        )
        return request(form, url=url)[0]

    try:
        tree = segments.document(request()[0])
        if args.command == "plan":
            return segments.plan(
                db,
                tree,
                probe,
                args.threshold,
                args.brand,
                args.country,
                discovery_page,
            )
        return segments.collect(
            db,
            tree,
            request,
            run,
            args.max_listings,
            args.country_priority,
        )
    except RequestFailure as exc:
        return str(exc)
    except ValueError as exc:
        outcome = str(exc)
        if outcome.startswith("missing_facets_") or outcome == "missing_reload_form":
            outcome = "unrecognized_page"
        if outcome not in {
            "unknown_country",
            "blocked",
            "unrecognized_page",
            "pagination_mismatch",
            "filter_mismatch",
            "year_filter_mismatch",
        }:
            raise
        storage.save(db, record, [], 0)
        return outcome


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
    directory = commands.add_parser("taxonomy")
    directory.add_argument("--archive", required=True)
    directory.set_defaults(retention_days=30)
    enrich = commands.add_parser("reenrich")
    enrich.add_argument("--archive", required=True, action="append")
    enrich.add_argument("--run", type=UUID, action="append")
    for command in ("collect", "import-archive", "plan", "collect-segments"):
        sub = commands.add_parser(command)
        sub.add_argument("--archive", required=True)
        sub.add_argument("--retention-days", type=int, default=30)
        sub.add_argument("--max-listings", type=int, default=5000)
        if command == "collect":
            sub.add_argument("--url", type=seed_url, action="append", required=True)
            sub.add_argument("--max-pages", type=int, default=500)
            sub.add_argument("--delay", type=float, default=1.5)
        elif command == "plan":
            sub.add_argument("--threshold", type=int, default=1900)
            sub.add_argument("--brand")
            sub.add_argument("--country", action="append", type=str.upper, default=[])
        elif command == "collect-segments":
            sub.add_argument("--country-priority", action="append", type=str.upper)
        elif command == "import-archive":
            sub.add_argument("--run", required=True, type=UUID)
    args = parser.parse_args()
    if args.command not in ("status", "reenrich") and not (
        getattr(args, "threshold", 1) > 0
        and 1 <= getattr(args, "max_listings", 1) <= 5000
        and 1 <= getattr(args, "max_pages", 1) <= 999999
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
        if args.command == "reenrich":
            if not all(Path(path).is_dir() for path in args.archive):
                raise ValueError("archive_not_found")
            roots = [archive.archive_root(path) for path in args.archive]
            runs = [str(r) for r in args.run] if args.run else None
            print(json.dumps(storage.reenrich(db, roots, runs)))
            return 0
        root = archive.archive_root(args.archive)
        details: dict = {}
        if args.command == "import-archive":
            run = str(args.run)
            outcome = replay(db, root, run, args.max_listings)
        else:
            archive.prune(root, args.retention_days)
            run = str(uuid4())
            storage.start(db, run, archive.now())
            try:
                if args.command == "taxonomy":

                    def request(url):
                        try:
                            body, record = request_page(
                                db, root, run, url, None, 0, 1.5, attempts=1
                            )
                        except RequestFailure as exc:
                            raise ValueError(str(exc)) from exc
                        storage.save(db, record, [], 0)
                        return body, record

                    try:
                        taxonomy.refresh(db, root, request, details)
                        outcome = "complete"
                    except ValueError as error:
                        outcome = str(error)
                        if outcome not in {
                            "blocked",
                            "unrecognized_page",
                            "archive_integrity",
                            "too_many_failed_brands",
                            "http_error",
                            "network_error",
                            "server_error",
                            "tls_error",
                        }:
                            raise
                elif args.command in ("plan", "collect-segments"):
                    outcome = segmented(db, args, root, run)
                else:
                    outcome = collect(db, args, root, run)
            except BaseException:
                storage.finish(db, run, "interrupted")
                raise
        storage.finish(db, run, outcome)
        print(json.dumps({"run": run, "status": outcome, **details}))
        return (
            0
            if outcome in {"complete", "limit_reached", "archive_imported", "planned"}
            else 2
        )


if __name__ == "__main__":
    raise SystemExit(main())
