import os
from dataclasses import astuple, fields

from psycopg2.extras import execute_values

from parser import Listing

SOURCE = "src_leparking_fr"


def monthly_limit():
    # An empty value (for instance `LEPARKING_MONTHLY_LIMIT=` in an
    # EnvironmentFile) means no monthly cap, like an absent variable.
    raw = os.environ.get("LEPARKING_MONTHLY_LIMIT", "").strip()
    limit = int(raw) if raw else None
    if limit is not None and limit < 0:
        raise ValueError("invalid_monthly_limit")
    return limit


MONTH = "date_trunc('month', statement_timestamp() AT TIME ZONE 'UTC')::date"


class QuotaExceeded(Exception):
    pass


def start(db, run, at):
    with db, db.cursor() as cur:
        cur.execute(
            "INSERT INTO run VALUES (%s,%s,'running') ON CONFLICT DO NOTHING", (run, at)
        )


def finish(db, run, status):
    with db, db.cursor() as cur:
        cur.execute(
            "UPDATE run SET status=%s WHERE id=%s AND status IN ('running','interrupted')",
            (status, run),
        )


def save(db, r, rows, rejected, checkpoint=None):
    with db, db.cursor() as cur:
        cur.execute(
            """INSERT INTO page VALUES (%(id)s,%(run_id)s,%(sha256)s,%(url)s,%(request_url)s,%(method)s,
                    %(http_status)s,%(observed_at)s,%(rejected)s)"""
            + " ON CONFLICT DO NOTHING RETURNING id",
            dict(r, rejected=rejected),
        )
        new_page = cur.fetchone()
        if not new_page and rows:
            cur.execute(
                "SELECT source_listing_id FROM observation WHERE page_id=%s", (r["id"],)
            )
            existing = {key for (key,) in cur}
            rows = [row for row in rows if row.source_listing_id not in existing]
        if not rows:
            if checkpoint:
                checkpoint(cur)
            return
        ids = [row.source_listing_id for row in rows]
        cur.execute("SELECT pg_advisory_xact_lock(211,1)")
        cur.execute(
            "SELECT " + MONTH + ", to_regclass('aw_leparking.quota_usage') IS NOT NULL"
        )
        month, migrated = cur.fetchone()
        limit = monthly_limit()
        if limit is not None:
            if migrated:
                cur.execute(
                    """SELECT coalesce((SELECT used FROM quota_usage WHERE month=%s),0),
                            (SELECT count(*) FROM monthly_quota WHERE month=%s AND source_listing_id=ANY(%s))""",
                    (month, month, ids),
                )
            else:
                cur.execute(
                    """SELECT count(*), count(*) FILTER (WHERE source_listing_id=ANY(%s))
                            FROM monthly_quota WHERE month=%s""",
                    (ids, month),
                )
            used, overlap = cur.fetchone()
            if overlap < len(ids) and used + len(ids) - overlap > limit:
                raise QuotaExceeded
        execute_values(
            cur,
            "INSERT INTO monthly_quota VALUES %s ON CONFLICT DO NOTHING",
            [(month, key) for key in ids],
        )
        columns = ",".join("o." + f.name for f in fields(Listing))
        latest = "coalesce(l.last_capture_id,l.page_id)" if migrated else "l.page_id"
        cur.execute(
            "SELECT (%s::timestamptz,%s::uuid)<(l.last_seen,"
            + latest
            + "),l.page_id::text,"
            + columns
            + " FROM listing l JOIN observation o USING(page_id,source_id,source_listing_id)"
            " WHERE l.source_id=%s AND l.source_listing_id=ANY(%s)",
            (r["observed_at"], r["id"], SOURCE, ids),
        )
        current = {}
        late = []
        for older, page_id, *values in cur:
            if older:
                late.append(values[0])
            else:
                current[values[0]] = (page_id, tuple(values))
        # Replay against the state at capture time, including old unchanged
        # receipts whose page ID never appeared in observation.
        if late:
            cur.execute(
                "SELECT DISTINCT ON (o.source_listing_id) o.page_id::text,"
                + columns
                + " FROM observation o JOIN page p ON p.id=o.page_id"
                " WHERE o.source_id=%s AND o.source_listing_id=ANY(%s)"
                " AND (p.observed_at,p.id)<=(%s,%s)"
                " ORDER BY o.source_listing_id,p.observed_at DESC,p.id DESC",
                (SOURCE, late, r["observed_at"], r["id"]),
            )
            current.update({record[1]: (record[0], record[1:]) for record in cur})
        changed = []
        pointers = {}
        for row in rows:
            key = row.source_listing_id
            values = astuple(row)
            if key in current and current[key][1] == values:
                pointers[key] = current[key][0]
            else:
                changed.append((r["id"], SOURCE, *values))
                pointers[key] = r["id"]
        execute_values(
            cur,
            "INSERT INTO observation(page_id,source_id,"
            + ",".join(f.name for f in fields(Listing))
            + ") VALUES %s",
            changed,
        )
        extra_column = ",last_capture_id" if migrated else ""
        incoming_id = "excluded.last_capture_id" if migrated else "excluded.page_id"
        stored_id = (
            "coalesce(listing.last_capture_id,listing.page_id)"
            if migrated
            else "listing.page_id"
        )
        newer = f"(excluded.last_seen,{incoming_id})>(listing.last_seen,{stored_id})"
        capture_update = (
            f",last_capture_id=CASE WHEN {newer} THEN excluded.last_capture_id ELSE {stored_id} END"
            if migrated
            else ""
        )
        execute_values(
            cur,
            f"""INSERT INTO listing(source_id,source_listing_id,page_id,first_seen,last_seen{extra_column}) VALUES %s
            ON CONFLICT(source_id,source_listing_id) DO UPDATE SET
            first_seen=least(listing.first_seen,excluded.first_seen),
            last_seen=greatest(listing.last_seen,excluded.last_seen),
            page_id=CASE WHEN {newer} THEN excluded.page_id ELSE listing.page_id END{capture_update}""",
            [
                (
                    SOURCE,
                    key,
                    pointers[key],
                    r["observed_at"],
                    r["observed_at"],
                    *((r["id"],) if migrated else ()),
                )
                for key in ids
            ],
        )
        if checkpoint:
            checkpoint(cur)


def withdraw_expired(db, *, idle_only=False):
    """Expire bounded batches under the collector lock, returning slots freed."""
    total = 0
    while True:
        with db, db.cursor() as cur:
            if idle_only:
                # The startup gate (211,3) keeps a timer batch from winning the
                # writer lock just as the continuous service starts. It must not
                # share (211,2), the session lock of refresh_catalog.py.
                cur.execute("SELECT pg_try_advisory_xact_lock(211,3)")
                if not cur.fetchone()[0]:
                    return total
                cur.execute("SELECT pg_try_advisory_xact_lock(211,0)")
                if not cur.fetchone()[0]:
                    return total
            cur.execute("""WITH stale AS (SELECT source_id,source_listing_id FROM listing
                WHERE withdrawn_at IS NULL AND last_seen <= now()-interval '192 hours' LIMIT 20000)
                UPDATE listing l SET withdrawn_at=now() FROM stale s
                WHERE (l.source_id,l.source_listing_id)=(s.source_id,s.source_listing_id)""")
            removed = cur.rowcount
        total += removed
        if removed < 20000:
            return total


def status(db):
    with db, db.cursor() as cur:
        cur.execute("SELECT to_regclass('aw_leparking.quota_usage')")
        if cur.fetchone()[0]:
            cur.execute(
                "SELECT coalesce((SELECT used FROM quota_usage WHERE month="
                + MONTH
                + "),0)"
            )
        else:
            cur.execute("SELECT count(*) FROM monthly_quota WHERE month=" + MONTH)
        used = cur.fetchone()[0]
        cur.execute(
            "SELECT id,status,started_at FROM run ORDER BY started_at DESC LIMIT 1"
        )
        return {"used": used, "limit": monthly_limit(), "latest": cur.fetchone()}


def reenrich(db, roots, runs):
    """Use database page identity and digest, updating only already admitted rows."""

    import archive
    from parser import parse

    names = [
        f.name
        for f in fields(Listing)
        if f.name not in ("source_listing_id", "title", "url")
    ]
    missing = 0
    changed = 0
    with db, db.cursor() as cur:
        cur.execute(
            """SELECT DISTINCT p.id::text, p.url, p.sha256,p.observed_at FROM page p
            JOIN observation o ON o.page_id=p.id
            WHERE (%s::uuid[] IS NULL OR run_id=ANY(%s::uuid[])) ORDER BY 1""",
            (runs, runs),
        )
        pages = cur.fetchall()
    if not pages:
        raise ValueError("archive_run_missing")
    for page_id, url, digest, captured in pages:
        for root in roots:
            try:
                body = archive.read_body(root, digest, captured)
                break
            except FileNotFoundError:
                continue
        else:
            missing += 1
            continue
        rows, _, _ = parse(body, url)
        with db, db.cursor() as cur:
            cur.execute(
                "SELECT source_listing_id FROM observation WHERE page_id=%s", (page_id,)
            )
            existing = {key for (key,) in cur}
            if not existing.issubset(row.source_listing_id for row in rows):
                raise ValueError("archived_observation_missing")
            assignments = ", ".join(f"{n}=%s" for n in names)
            for row in rows:
                if row.source_listing_id in existing:
                    values = tuple(getattr(row, n) for n in names)
                    cur.execute(
                        "UPDATE observation SET "
                        + assignments
                        + " WHERE page_id=%s AND source_listing_id=%s AND ("
                        + ",".join(names)
                        + ") IS DISTINCT FROM ("
                        + ",".join(["%s"] * len(names))
                        + ")",
                        (*values, page_id, row.source_listing_id, *values),
                    )
                    changed += cur.rowcount
    return {"updated": changed, "missing_bodies": missing}
