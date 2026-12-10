"""Resumable world sweep. One coordinator holds the legacy writer session lock."""

import argparse
import http.client
import json
import math
import os
import random
import re
import shutil
import signal
import threading
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from contextlib import closing
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from uuid import uuid4

import psycopg2
from psycopg2.extras import Json, RealDictCursor, execute_values

import archive
import segments
import storage
import sweep_plan
from cli import check_declaration
from governor import Governor, Halt
from parser import CHALLENGE, NextPage, parse, reload_fields, result_url
from refresh_catalog import log

HOURS = 96
DEFAULT_ACTIVE_LIMIT = 2_000_000
GIB = 1024**3
# Owner decision of 7 December 2026: about 2 to 2.5 requests/s at most.
DEFAULT_RPS = 2.0
MAX_RPS = 2.5
DEFAULT_HEAD_RPS = 0.2
MAX_HEAD_RPS = 0.5
IDLE_STEP = 300
# A challenge marker only counts outside a recognised result list: listing
# titles may legitimately contain words such as "Challenge".
RESULTS = re.compile(rb"""id=["']?resultats["'\s>]""")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def transport(url, form):
    if url not in (segments.ROOT, segments.INDEX):
        result_url(url)
    return send("https://www.leparking.fr/" if form else url, form)


def send(endpoint, form):
    req = Request(
        endpoint,
        data=urlencode(form).encode() if form else None,
        headers={"User-Agent": "AutoWorld/1.0", "Accept": "text/html"},
    )
    opener = build_opener(ProxyHandler({}), NoRedirect())
    try:
        response = opener.open(req, timeout=30)
    except HTTPError as exc:
        response = exc
    with response:
        body = response.read(16 * 1024 * 1024 + 1)
        if len(body) > 16 * 1024 * 1024:
            raise Halt("oversized_page")
        # A bounded HTTPResponse.read may return early at EOF without raising.
        # Its remaining length accounts for HTTP framing (including chunking).
        if response.status == 200 and response.length:
            raise http.client.IncompleteRead(body, response.length)
        return response.status, body, response.headers.get("Retry-After")


def retry_seconds(value):
    if not value:
        return 0
    if value.isascii() and value.isdigit():
        return min(86400, int(value[:10]))
    try:
        return max(
            0, (parsedate_to_datetime(value) - datetime.now(UTC)).total_seconds()
        )
    except (ValueError, TypeError, OverflowError):
        return 0


def purge(root, days, now):
    cutoff = now - timedelta(days=days, hours=1)
    for path in root.glob("sweep-??????????"):
        if re.fullmatch(r"sweep-\d{10}", path.name) and path.name < cutoff.strftime(
            "sweep-%Y%m%d%H"
        ):
            shutil.rmtree(path)


class Source:
    def __init__(self, governor, root, run, fetch=transport, delay=None):
        self.governor, self.root, self.run = governor, root, run
        self.fetch = fetch
        self.delay = governor.pause if delay is None else delay
        self.lock = threading.Lock()
        self.free_slots: int | None = None
        self.pages = self.listings = 0

    def refuse(self, reason):
        self.governor.halt(reason)
        archive.atomic(
            self.root / "source-stop.json",
            json.dumps({"reason": reason, "at": archive.now()}).encode(),
        )

    def request(self, db, url, form=None):
        for _ in range(3):
            self.delay(1.5 + random.uniform(0, 0.5))
            self.governor.acquire()
            start = time.monotonic()
            try:
                status, body, retry = self.fetch(url, form)
            except Halt as exc:
                # Oversized responses stop every stream, not only this worker.
                self.governor.halt(str(exc))
                raise
            except (OSError, URLError, http.client.HTTPException) as exc:
                status, body, retry = 0, b"", None
                if "CERTIFICATE_VERIFY_FAILED" in str(exc):
                    self.governor.halt("tls_error")
                    raise Halt("tls_error") from None
            elapsed = time.monotonic() - start
            challenge = (
                RESULTS.search(body) is None and CHALLENGE.search(body) is not None
            )
            success = status == 200 and not challenge
            stop = None
            if success:
                self.governor.success(elapsed)
            elif status not in (429, 503, 502, 504, 0) or challenge:
                self.refuse("source_refusal")
                stop = "source_refusal"
            else:
                try:
                    self.governor.slowdown("repeated_refusal", retry_seconds(retry))
                except Halt:
                    self.refuse("repeated_refusal")
                    stop = "repeated_refusal"
            captured = datetime.now(UTC)
            bucket = self.root / captured.strftime("sweep-%Y%m%d%H")
            bucket.mkdir(mode=0o700, exist_ok=True)
            record = archive.capture(
                bucket,
                self.run,
                body,
                url,
                status,
                5000,
                bool(form),
                observed_at=captured.isoformat(),
            )
            with self.lock:
                self.pages += 1
            if success:
                return body, record
            log(
                "request_error",
                http_status=status,
                backoff_seconds=self.governor.backoff,
                stopped=stop is not None,
                rps_limit=self.governor.rate,
            )
            storage.save(db, record, [], 0)
            if stop:
                raise Halt(stop)
        self.refuse("repeated_refusal")
        raise Halt("repeated_refusal")

    def discovery(self, db, url):
        body, receipt = self.request(db, url)
        storage.save(db, receipt, [], 0)
        return body


def insert_jobs(cur, cycle, jobs, parent=None, boundary=False):
    execute_values(
        cur,
        """INSERT INTO sweep_segment(cycle,key,spec,priority,expected,parent,boundary,due_at)
        SELECT v.cycle,v.key::uuid,v.spec::jsonb,v.priority,v.expected,v.parent::uuid,v.boundary,
               coalesce(prev.full_started_at,s.started_at)+interval '96 hours'
        FROM (VALUES %s) v(cycle,key,spec,priority,expected,parent,boundary)
        JOIN sweep s ON s.id=v.cycle
        LEFT JOIN sweep_segment prev ON prev.cycle=v.cycle-1 AND prev.key=v.key::uuid
        ON CONFLICT DO NOTHING""",
        [
            (cycle, sweep_plan.key(spec), Json(spec), rank, count, parent, boundary)
            for spec, rank, count in jobs
        ],
    )


def prepare(db, source, tree, cycle):
    directory = segments.brand_index(source.discovery(db, segments.INDEX))
    known = segments.facets(tree, "id_marque")
    by_label = {label.upper(): (k, n) for k, (label, n) in known.items()}
    jobs = []
    for label in sorted(directory.keys() | by_label.keys()):
        if label in by_label:
            brand, count = by_label[label]
            spec = {"brand": brand}
        else:
            spec, count = {"url": directory[label], "label": label}, 0
        jobs.append((spec, -1, count))
    with db, db.cursor() as cur:
        insert_jobs(cur, cycle, jobs)
        cur.execute(
            "UPDATE sweep SET status='running',site_expected=%s WHERE id=%s",
            (int(segments.context(tree)["nb_results"]), cycle),
        )


def resolved_brand(db, source, cycle, job):
    spec = job["spec"]
    tree = segments.document(source.discovery(db, spec["url"]))
    try:
        brand = segments.resolve_brand(tree, spec["label"])
    except ValueError:
        with db, db.cursor() as cur:
            cur.execute(
                "UPDATE sweep_segment SET state='gap',reason='brand_identity' WHERE cycle=%s AND key=%s",
                (cycle, job["key"]),
            )
        return
    with db, db.cursor() as cur:
        insert_jobs(
            cur,
            cycle,
            [({"brand": brand}, -1, int(segments.context(tree)["nb_results"]))],
        )
        cur.execute(
            "UPDATE sweep_segment SET state='alias',resolved_brand=%s WHERE cycle=%s AND key=%s",
            (brand, cycle, job["key"]),
        )


def page_checkpoint(
    cycle,
    key,
    page,
    count,
    ids,
    organic,
    seen,
    head,
    reason,
    done,
    retried,
    boundary,
    deferred,
):
    def checkpoint(cur):
        if organic and not head:
            cur.execute(
                """UPDATE listing SET sweep_cycle=%s,sweep_key=%s,withdrawn_at=NULL
                          WHERE source_id=%s AND source_listing_id=ANY(%s) AND sweep_cycle IS DISTINCT FROM %s""",
                (cycle, key, storage.SOURCE, organic, cycle),
            )
            distinct = cur.rowcount
            if distinct < len(organic):
                cur.execute(
                    """UPDATE listing SET sweep_key=%s WHERE source_id=%s AND source_listing_id=ANY(%s)
                            AND sweep_key IS DISTINCT FROM %s""",
                    (key, storage.SOURCE, organic, key),
                )
            if distinct:
                cur.execute(
                    "UPDATE sweep SET unique_seen=unique_seen+%s WHERE id=%s",
                    (distinct, cycle),
                )
        if not head:
            if deferred:
                cur.execute(
                    """INSERT INTO sweep_deferred SELECT %s,id FROM unnest(%s::text[]) id
                    WHERE NOT EXISTS (SELECT FROM listing WHERE source_id=%s AND source_listing_id=id
                    AND sweep_cycle=%s) ON CONFLICT DO NOTHING""",
                    (cycle, deferred, storage.SOURCE, cycle),
                )
            if organic:
                cur.execute(
                    "DELETE FROM sweep_deferred WHERE cycle=%s AND source_listing_id=ANY(%s)",
                    (cycle, organic),
                )
        if ids:
            cur.execute(
                """UPDATE listing SET withdrawn_at=NULL WHERE source_id=%s
                        AND source_listing_id=ANY(%s) AND withdrawn_at IS NOT NULL""",
                (storage.SOURCE, ids),
            )
        if head:
            cur.execute(
                "UPDATE sweep_segment SET head_at=now(),state='done' WHERE cycle=%s AND key=%s",
                (cycle, key),
            )
            return
        if reason and not retried:
            # One fresh scan with smaller partitions can resolve a moving boundary.
            cur.execute(
                """UPDATE sweep_segment SET state='pending',retried=true,cursor_page=1,
                        seen='{}',measured=NULL,reason=%s WHERE cycle=%s AND key=%s""",
                (reason, cycle, key),
            )
            return
        state = "gap" if reason else "done" if done else "busy"
        cur.execute(
            """UPDATE sweep_segment SET state=%s,measured=coalesce(measured,%s),cursor_page=%s,
                    seen=%s,reason=%s,full_started_at=coalesce(full_started_at,now()),
                    head_at=CASE WHEN %s THEN now() ELSE head_at END
                    WHERE cycle=%s AND key=%s""",
            (
                state,
                count,
                page if done else page + 1,
                [] if done else sorted(seen),
                reason,
                page == 1,
                cycle,
                key,
            ),
        )
        if boundary and done and not reason:
            cur.execute(
                "UPDATE sweep SET boundary_remaining=boundary_remaining-%s WHERE id=%s",
                (len(seen), cycle),
            )

    return checkpoint


def scan(db, source, seed_fields, cycle, job, head, models, existing):
    spec, key = job["spec"], job["key"]
    if "url" in spec:
        return resolved_brand(db, source, cycle, job)
    model_ids = models.get(spec["brand"])
    if model_ids is None and not head:
        with db, db.cursor() as cur:
            cur.execute(
                """SELECT t.model_id FROM sweep_segment s JOIN taxonomy_site t
                        ON upper(t.brand)=s.spec->>'label' WHERE s.cycle=%s AND s.resolved_brand=%s
                        AND t.model_id ~ '^[0-9]+$'""",
                (cycle, spec["brand"]),
            )
            model_ids = {m for (m,) in cur}
    allowance = job.get("allowance")
    seen = set(job["seen"])
    page = 1 if head else job["cursor_page"]
    while True:
        url = (
            segments.ROOT
            + "segment-"
            + key
            + ".html"
            + (f"?page={page}" if page > 1 else "")
        )
        form = sweep_plan.form_for(seed_fields, spec, page)
        body, receipt = source.request(db, url, form)
        try:
            result = segments.document(body)
            count = sweep_plan.verify(result, form)
            children = (
                []
                if head or page > 1
                else sweep_plan.children(
                    result,
                    spec,
                    count,
                    job["priority"],
                    model_ids,
                    max(1, min(sweep_plan.THRESHOLD, count // 2))
                    if job["retried"]
                    else sweep_plan.THRESHOLD,
                    existing.get((spec["brand"], spec.get("country")), ()),
                )
            )
            if (
                job.get("require_country")
                and count
                and (
                    not children
                    or any("country" not in child for child, _, _ in children)
                )
            ):
                with db, db.cursor() as cur:
                    cur.execute(
                        "UPDATE sweep_segment SET state='gap',reason='country_partition' WHERE cycle=%s AND key=%s",
                        (cycle, key),
                    )
                storage.save(db, receipt, [], 0)
                return
            if children:

                def split(cur, children=children, count=count):
                    insert_jobs(cur, cycle, children, key, job["boundary"])
                    cur.execute(
                        "UPDATE sweep_segment SET state='split',full_started_at=now(),measured=%s WHERE cycle=%s AND key=%s",
                        (count, cycle, key),
                    )

                storage.save(db, receipt, [], 0, split)
                return
            rows, rejected, following = parse(body, url)
        except ValueError as exc:
            storage.save(db, receipt, [], 0)
            if str(exc) != "repeated_page":
                source.refuse("unexpected_page")
                raise Halt("unexpected_page") from None
            rows, rejected, following = [], 0, None
        # A boundary leaf may end in the middle of a page. Resume from its
        # persisted ordinary identities, including after a worker interruption.
        if allowance is not None:
            prefix = []
            remaining = allowance - len(seen)
            page_ids = set()
            for row in rows:
                if (
                    not row.sponsored
                    and row.source_listing_id not in seen
                    and row.source_listing_id not in page_ids
                ):
                    remaining -= 1
                    page_ids.add(row.source_listing_id)
                prefix.append(row)
                if remaining == 0:
                    break
            rows = prefix
        organic = [row.source_listing_id for row in rows if not row.sponsored]
        fresh = set(organic) - seen
        seen.update(organic)
        reason = None
        if not head:
            if rejected or (page > 1 and not fresh):
                reason = "unreadable_or_repeated"
            elif allowance is not None and len(seen) == allowance:
                following = None
            elif following and (page == 80 or not isinstance(following, NextPage)):
                reason = "incomplete_pagination"
            elif not following and len(seen) != count:
                reason = "count_mismatch"
        done = head or reason or not following

        # The coordinator owns the writer session lock. Serialize slot admission
        # with commit, and recount the active stock on every process restart.
        with source.lock:
            admitted = rows
            added = 0
            if source.free_slots is not None:
                with db, db.cursor() as cur:
                    cur.execute(
                        "SELECT source_listing_id FROM listing WHERE withdrawn_at IS NULL AND source_id=%s AND source_listing_id=ANY(%s)",
                        (storage.SOURCE, [r.source_listing_id for r in rows]),
                    )
                    active = {identity for (identity,) in cur}
                admitted = []
                for row in rows:
                    if row.source_listing_id not in active:
                        # A head read on a leaf inside the scope admits new
                        # organic listings while slots remain. The boundary
                        # leaf keeps the frozen cut of its cycle.
                        if (
                            (head and job["boundary"])
                            or row.sponsored
                            or added >= source.free_slots
                        ):
                            continue
                        active.add(row.source_listing_id)
                        added += 1
                    admitted.append(row)

            checkpoint = page_checkpoint(
                cycle,
                key,
                page,
                count,
                [r.source_listing_id for r in admitted],
                [r.source_listing_id for r in admitted if not r.sponsored],
                seen,
                head,
                reason,
                done,
                job["retried"],
                allowance is not None,
                sorted(set(organic) - {r.source_listing_id for r in admitted}),
            )
            try:
                storage.save(db, receipt, admitted, rejected, checkpoint)
            except storage.QuotaExceeded:
                source.governor.halt("monthly_quota")
                storage.save(db, receipt, [], rejected)
                raise Halt("monthly_quota") from None
            if source.free_slots is not None:
                source.free_slots -= added
            source.listings += len(admitted)
        if done:
            return
        page += 1


def claim_head(cur, cycle):
    """Daily page-one read of a finished leaf of the given cycle."""
    cur.execute(
        """SELECT * FROM sweep_segment WHERE cycle=%s AND state='done'
        AND head_at < now()-interval '24 hours' ORDER BY head_at LIMIT 1""",
        (cycle,),
    )
    job = cur.fetchone()
    if job:
        cur.execute(
            "UPDATE sweep_segment SET state='head' WHERE cycle=%s AND key=%s",
            (cycle, job["key"]),
        )
    return job


def claim_scope(db, cycle, heads):
    """Plan all brand totals first, then freeze a deterministic country prefix."""
    with db, db.cursor(cursor_factory=RealDictCursor) as cur:
        cur.execute("SELECT * FROM sweep WHERE id=%s FOR UPDATE", (cycle,))
        sweep = cur.fetchone()
        limit = sweep["active_limit"]
        if not sweep["scope_ready"]:
            cur.execute(
                "SELECT * FROM sweep_segment WHERE cycle=%s AND priority=-1 AND state IN ('pending','busy') ORDER BY (state='busy'), key LIMIT 1",
                (cycle,),
            )
            job = cur.fetchone()
            if job:
                if job["state"] == "busy":
                    return None
                cur.execute(
                    "UPDATE sweep_segment SET state='busy' WHERE cycle=%s AND key=%s",
                    (cycle, job["key"]),
                )
                job["require_country"] = True
                return job, False
            cur.execute(
                """WITH ranked AS (
                SELECT key,expected,sum(expected) OVER (ORDER BY priority,key) AS running
                FROM sweep_segment WHERE cycle=%s AND state='pending')
                UPDATE sweep_segment s SET state=CASE WHEN running- r.expected >= %s THEN 'outside' ELSE 'pending' END,
                    boundary=running-r.expected < %s AND running > %s
                FROM ranked r WHERE s.cycle=%s AND s.key=r.key""",
                (cycle, limit, limit, limit, cycle),
            )
            cur.execute(
                """UPDATE sweep SET scope_ready=true,boundary_remaining=%s-
                (SELECT coalesce(sum(expected),0) FROM sweep_segment WHERE cycle=%s AND state='pending' AND NOT boundary)
                WHERE id=%s RETURNING boundary_remaining""",
                (limit, cycle, cycle),
            )
            remaining = cur.fetchone()["boundary_remaining"]
        else:
            remaining = sweep["boundary_remaining"]
        if heads:
            job = claim_head(cur, cycle)
            if job:
                return job, True
        # Full national partitions run in parallel. Only the single partition
        # straddling the cut uses one worker, in stable key order on every visit.
        cur.execute(
            """SELECT * FROM sweep_segment WHERE cycle=%s AND state='pending' AND NOT boundary
                     AND priority=(SELECT min(priority) FROM sweep_segment WHERE cycle=%s
                        AND NOT boundary AND state IN ('busy','pending'))
                     ORDER BY due_at,key LIMIT 1""",
            (cycle, cycle),
        )
        job = cur.fetchone()
        if job is None and remaining > 0:
            cur.execute(
                """SELECT * FROM sweep_segment WHERE cycle=%s AND state='pending' AND boundary
                AND NOT EXISTS(SELECT FROM sweep_segment WHERE cycle=%s AND state='busy')
                ORDER BY key LIMIT 1""",
                (cycle, cycle),
            )
            job = cur.fetchone()
            if job:
                job["allowance"] = remaining
        if job:
            cur.execute(
                "UPDATE sweep_segment SET state='busy' WHERE cycle=%s AND key=%s",
                (cycle, job["key"]),
            )
            return job, False
        if remaining == 0:
            cur.execute(
                "UPDATE sweep_segment SET state='outside' WHERE cycle=%s AND state='pending' AND boundary",
                (cycle,),
            )
        return None


def claim(db, cycle, heads):
    with db, db.cursor(cursor_factory=RealDictCursor) as cur:
        for head in [True, False] if heads else [False]:
            if head:
                cur.execute(
                    """SELECT p.* FROM sweep_segment p
                    WHERE p.cycle IN (%s,%s-1) AND p.state='done'
                    AND p.head_at < now()-interval '24 hours'
                    AND (p.cycle=%s OR NOT EXISTS(SELECT FROM sweep_segment n WHERE n.cycle=%s
                        AND n.key=p.key AND n.state <> 'pending'))
                    ORDER BY p.head_at LIMIT 1""",
                    (cycle, cycle, cycle, cycle),
                )
            else:
                cur.execute(
                    """SELECT * FROM sweep_segment WHERE cycle=%s AND state='pending'
                            AND due_at <= now()+interval '6 hours' ORDER BY due_at,priority,key LIMIT 1""",
                    (cycle,),
                )
                urgent = cur.fetchone()
                if urgent:
                    cur.execute(
                        "UPDATE sweep_segment SET state='busy' WHERE cycle=%s AND key=%s",
                        (cycle, urgent["key"]),
                    )
                    return urgent, False
                cur.execute(
                    """SELECT * FROM sweep_segment WHERE cycle=%s AND state='pending'
                            ORDER BY priority,key LIMIT 1""",
                    (cycle,),
                )
            job = cur.fetchone()
            if job:
                cur.execute(
                    "UPDATE sweep_segment SET state=%s WHERE cycle=%s AND key=%s",
                    ("head" if head else "busy", job["cycle"], job["key"]),
                )
                return job, head
    return None


def report(db, source, cycle, start, args):
    with db, db.cursor() as cur:
        cur.execute(
            """SELECT count(*) FILTER (WHERE state='done'), count(*) FILTER (WHERE state='gap'),
            count(*) FILTER (WHERE state IN ('pending','busy','head')),
            extract(epoch from now()-started_at),pg_database_size(current_database()),site_expected,unique_seen,
            (SELECT count(*) FROM sweep_deferred WHERE cycle=id)
            FROM sweep LEFT JOIN sweep_segment ON cycle=id WHERE id=%s GROUP BY id""",
            (cycle,),
        )
        done, gaps, pending, age, size, site_expected, admitted, deferred = (
            cur.fetchone()
        )
    seen = admitted + deferred
    expected = site_expected
    if expected is not None and args.active_limit is not None:
        expected = min(expected, args.active_limit)
    elapsed = max(1, time.monotonic() - start)
    speed = source.pages * 3600 / elapsed
    age_hours = float(age) / 3600
    eta = (
        max(0, expected - seen) * age_hours / seen
        if seen and expected is not None
        else None
    )
    log(
        "cycle_overdue" if float(age) > HOURS * 3600 else "progress",
        cycle=cycle,
        complete=done,
        gaps=gaps,
        pending=pending,
        site_expected=site_expected,
        scope_expected=expected,
        active_limit=args.active_limit,
        available_slots=source.free_slots,
        unique_seen=admitted,
        deferred_count=deferred,
        scope_seen=seen,
        percent=round(100 * seen / expected, 2) if expected else None,
        required_useful_rps=round(
            max(0, expected - seen) / 22.8 / ((HOURS - age_hours) * 3600), 3
        )
        if expected is not None and age_hours < HOURS
        else None,
        forecast_late=eta is not None and eta + age_hours > HOURS,
        elapsed_hours=float(age) / 3600,
        eta_remaining_hours=eta,
        pages_hour=round(speed),
        listings_hour=round(source.listings * 3600 / elapsed),
        errors=source.governor.errors,
        rps_limit=source.governor.rate,
        backoff_seconds=source.governor.backoff,
    )
    check_capacity(source, args, size)


def check_capacity(source, args, size):
    purge(source.root, args.retention_days, datetime.now(UTC))
    filesystem = os.statvfs(source.root)
    low_inodes = filesystem.f_files > 0 and filesystem.f_favail < min(
        65536, max(4096, filesystem.f_files // 100)
    )
    if (
        low_inodes
        or size >= args.db_gib * GIB
        or shutil.disk_usage(source.root).free < args.reserve_gib * GIB
    ):
        raise Halt("capacity_limit")


def finish_cycle(db, cycle):
    with db, db.cursor() as cur:
        cur.execute(
            """SELECT (SELECT unique_seen+(SELECT count(*) FROM sweep_deferred WHERE cycle=id)<>least(active_limit,site_expected) FROM sweep WHERE id=%s) OR
            EXISTS(SELECT FROM sweep_segment WHERE cycle=%s AND state='gap') OR
            EXISTS(SELECT FROM sweep_segment p LEFT JOIN sweep_segment c ON c.cycle=p.cycle AND c.parent=p.key
                   WHERE p.cycle=%s AND p.state='split' AND NOT p.boundary GROUP BY p.key,p.measured
                   HAVING coalesce(sum(CASE WHEN c.state='outside' THEN c.expected ELSE c.measured END),0)<>p.measured) OR
            (SELECT coalesce(sum(measured),0) FROM sweep_segment WHERE cycle=%s AND parent IS NULL
             AND spec ? 'brand') <> (SELECT site_expected FROM sweep WHERE id=%s)""",
            (cycle,) * 5,
        )
        partial = cur.fetchone()[0]
        cur.execute(
            """UPDATE sweep SET status=%s,finished_at=now(),deferred_count=
            (SELECT count(*) FROM sweep_deferred WHERE cycle=id) WHERE id=%s""",
            ("partial" if partial else "complete", cycle),
        )
        cur.execute("DELETE FROM sweep_deferred WHERE cycle=%s", (cycle,))
    return "partial" if partial else "complete"


def expire(db, source):
    with source.lock:
        removed = storage.withdraw_expired(db)
        if source.free_slots is not None:
            source.free_slots += removed


def close_stale(cur, limit):
    """Close an open cycle planned under another active limit."""
    cur.execute(
        """WITH closed AS (UPDATE sweep SET finished_at=now(),status='partial',
            deferred_count=(SELECT count(*) FROM sweep_deferred WHERE cycle=id)
            WHERE finished_at IS NULL AND active_limit IS DISTINCT FROM %s RETURNING id)
            DELETE FROM sweep_deferred WHERE cycle IN (SELECT id FROM closed)""",
        (limit,),
    )


def count_slots(db, source, args):
    expire(db, source)
    if args.active_limit is not None:
        with db, db.cursor() as cur:
            cur.execute("SELECT count(*) FROM listing WHERE withdrawn_at IS NULL")
            source.free_slots = args.active_limit - cur.fetchone()[0]
            if source.free_slots < 0:
                raise Halt("active_limit_below_stock")


def cycle_due(db, limit):
    """None to start or resume a pass now, else (earliest next start, last cycle).

    Full passes start at least HOURS after the start of the previous one, so
    the whole scope is read about every four days whatever the pass duration.
    """
    with db, db.cursor() as cur:
        close_stale(cur, limit)
        cur.execute(
            "SELECT bool_or(finished_at IS NULL),max(started_at),max(id) FROM sweep"
        )
        running, started, last = cur.fetchone()
    if running or started is None:
        return None
    return started + timedelta(hours=HOURS), last


def run_cycle(db, connect, source, args):
    with db, db.cursor() as cur:
        close_stale(cur, args.active_limit)
        cur.execute("SELECT id,status FROM sweep WHERE finished_at IS NULL")
        current = cur.fetchone()
        if not current:
            cur.execute(
                "INSERT INTO sweep(active_limit) VALUES (%s) RETURNING id,status",
                (args.active_limit,),
            )
            current = cur.fetchone()
        cycle, status = current
        cur.execute(
            """UPDATE sweep_segment SET state=CASE state WHEN 'head' THEN 'done' ELSE 'pending' END
                    WHERE cycle IN (%s,%s-1) AND state IN ('busy','head')""",
            (cycle, cycle),
        )
    count_slots(db, source, args)
    start = time.monotonic()
    report(db, source, cycle, start, args)
    tree = segments.document(source.discovery(db, segments.ROOT))
    if status == "planning":
        prepare(db, source, tree, cycle)
    with db, db.cursor() as cur:
        cur.execute(
            "SELECT site_expected > active_limit FROM sweep WHERE id=%s", (cycle,)
        )
        claim_job = claim_scope if cur.fetchone()[0] else claim
    with db, db.cursor() as cur:
        cur.execute("""SELECT DISTINCT brand_id,country_id,year_min,year_max FROM segment
                    WHERE month=(SELECT max(month) FROM segment) AND model_id IS NULL
                    AND year_min IS NOT NULL AND year_max IS NOT NULL""")
        existing: dict[tuple, list] = {}
        for brand, country, lo, hi in cur:
            existing.setdefault((brand, country), []).append((lo, hi))
        cur.execute(
            "SELECT brand,model_id FROM taxonomy_site WHERE model_id IS NOT NULL"
        )
        by_name: dict[str, set[str]] = {}
        for label, model in cur:
            if model.isascii() and model.isdigit():
                by_name.setdefault(label.upper(), set()).add(model)
    models = {
        k: by_name.get(label.upper(), set())
        for k, (label, _) in segments.facets(tree, "id_marque").items()
    }

    seed_fields = reload_fields(tree, 1)

    def work(job, head):
        try:
            with closing(connect()) as worker:
                scan(
                    worker,
                    source,
                    seed_fields,
                    job["cycle"],
                    job,
                    head,
                    models,
                    existing,
                )
        except BaseException:
            source.governor.halt("worker_failure")
            raise

    futures: set = set()
    head_futures: set = set()
    next_report = start + 60

    def heartbeat():
        nonlocal next_report
        if source.governor.halted:
            raise Halt(source.governor.halted)
        if time.monotonic() >= next_report:
            expire(db, source)
            report(db, source, cycle, start, args)
            next_report = time.monotonic() + 60

    with ThreadPoolExecutor(args.streams) as pool:
        try:
            while True:
                heartbeat()
                while len(futures) < args.streams:
                    item = claim_job(
                        db, cycle, len(head_futures) < max(1, args.streams // 4)
                    )
                    if not item:
                        break
                    future = pool.submit(work, *item)
                    futures.add(future)
                    if item[1]:
                        head_futures.add(future)
                if not futures:
                    break
                completed, futures = wait(
                    futures, timeout=10, return_when=FIRST_COMPLETED
                )
                head_futures.difference_update(completed)
                for future in completed:
                    future.result()
        finally:
            if futures:
                source.governor.halt("interrupted")
    report(db, source, cycle, start, args)
    return finish_cycle(db, cycle)


def await_cycle(db, source, args, due, cycle, now, pause):
    """Between two full passes, only daily head reads run, at a low rate."""
    governor = source.governor
    with db, db.cursor() as cur:
        cur.execute(
            "UPDATE sweep_segment SET state='done' WHERE cycle=%s AND state='head'",
            (cycle,),
        )
    count_slots(db, source, args)
    governor.cap(args.head_rps)
    seed_fields = None
    heads = 0
    next_report = now()
    try:
        while not governor.halted and now() < due:
            if now() >= next_report:
                expire(db, source)
                with db, db.cursor() as cur:
                    cur.execute("SELECT pg_database_size(current_database())")
                    size = cur.fetchone()[0]
                log(
                    "waiting",
                    cycle=cycle,
                    next_cycle_hours=round((due - now()).total_seconds() / 3600, 2),
                    heads=heads,
                    available_slots=source.free_slots,
                    rps_limit=governor.rate,
                )
                check_capacity(source, args, size)
                next_report = now() + timedelta(seconds=IDLE_STEP)
            with db, db.cursor(cursor_factory=RealDictCursor) as cur:
                job = claim_head(cur, cycle)
            if job is None:
                pause(
                    max(
                        0.0,
                        min(
                            (due - now()).total_seconds(),
                            (next_report - now()).total_seconds(),
                        ),
                    )
                )
                continue
            if seed_fields is None:
                tree = segments.document(source.discovery(db, segments.ROOT))
                seed_fields = reload_fields(tree, 1)
            scan(db, source, seed_fields, cycle, job, True, {}, {})
            heads += 1
    finally:
        governor.cap(args.rps)
    if governor.halted:
        raise Halt(governor.halted)
    return heads


def serve(
    db,
    connect,
    governor,
    root,
    args,
    fetch=transport,
    delay=None,
    now=lambda: datetime.now(UTC),
    pause=None,
):
    pause = pause or governor.pause
    while not governor.halted:
        run = str(uuid4())
        storage.start(db, run, archive.now())
        source = Source(governor, root, run, fetch, delay)
        try:
            gate = cycle_due(db, args.active_limit)
            if gate and now() < gate[0]:
                await_cycle(db, source, args, gate[0], gate[1], now, pause)
                outcome = "waiting"
            else:
                outcome = run_cycle(db, connect, source, args)
                log("cycle_" + outcome)
        except Halt as exc:
            storage.finish(db, run, str(exc))
            raise
        except BaseException:
            storage.finish(db, run, "interrupted")
            raise
        storage.finish(db, run, outcome)


def active_limit(value):
    if value == "unlimited":
        return None
    limit = int(value)
    if not 0 < limit <= 2_147_483_647:
        raise ValueError("invalid active limit")
    return limit


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--service", required=True)
    parser.add_argument("--archive", required=True, type=Path)
    parser.add_argument("--rps", default=DEFAULT_RPS, type=float)
    parser.add_argument("--head-rps", default=DEFAULT_HEAD_RPS, type=float)
    parser.add_argument("--streams", default=8, type=int)
    parser.add_argument("--retention-days", default=3, type=int)
    parser.add_argument("--db-gib", default=72, type=int)
    parser.add_argument("--reserve-gib", default=40, type=int)
    parser.add_argument(
        "--active-limit",
        type=active_limit,
        default=os.environ.get("LEPARKING_ACTIVE_LIMIT", str(DEFAULT_ACTIVE_LIMIT)),
    )
    args = parser.parse_args(argv)
    if not (
        math.isfinite(args.rps)
        and math.isfinite(args.head_rps)
        and 0 < args.rps <= MAX_RPS
        and 0 < args.head_rps <= min(args.rps, MAX_HEAD_RPS)
        and 1 <= args.streams <= 32
        and min(args.retention_days, args.db_gib, args.reserve_gib) > 0
    ):
        parser.error("invalid_bounds")
    return args


def main():
    args = parse_args()
    check_declaration()
    storage.monthly_limit()
    root = archive.archive_root(args.archive)
    if (root / "source-stop.json").exists():
        raise Halt("source_stop_latched")
    governor = Governor(args.rps)
    signal.signal(signal.SIGTERM, lambda *_: governor.halt("shutdown"))

    def connect():
        return psycopg2.connect(
            service=args.service,
            connect_timeout=8,
            options="-c search_path=aw_leparking,pg_catalog -c statement_timeout=60s",
        )

    with closing(connect()) as db:
        with db, db.cursor() as cur:
            cur.execute("SELECT pg_advisory_xact_lock(211,3)")
            cur.execute("SELECT pg_try_advisory_lock(211,0)")
            if not cur.fetchone()[0]:
                raise Halt("collector_busy")
        serve(db, connect, governor, root, args)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001 - never emit source text or SQL parameters to the journal
        reason = str(exc) if isinstance(exc, Halt) else type(exc).__name__
        log("stopped", reason=reason)
        raise SystemExit(0 if reason == "shutdown" else 2) from None
