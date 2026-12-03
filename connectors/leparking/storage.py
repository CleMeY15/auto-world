from dataclasses import astuple, fields

from psycopg2.extras import execute_values

from parser import Listing

SOURCE = "src_leparking_fr"
LIMIT = 800_000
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
        if checkpoint:
            checkpoint(cur)
        if not rows:
            return
        ids = [row.source_listing_id for row in rows]
        cur.execute("SELECT pg_advisory_xact_lock(211,1)")
        cur.execute("SELECT " + MONTH)
        month = cur.fetchone()[0]
        cur.execute(
            """SELECT count(*), count(*) FILTER (WHERE source_listing_id=ANY(%s))
                       FROM monthly_quota WHERE month=%s""",
            (ids, month),
        )
        used, overlap = cur.fetchone()
        if used + len(ids) - overlap > LIMIT:
            raise QuotaExceeded
        execute_values(
            cur,
            "INSERT INTO monthly_quota VALUES %s ON CONFLICT DO NOTHING",
            [(month, key) for key in ids],
        )
        execute_values(
            cur,
            "INSERT INTO observation(page_id,source_id,"
            + ",".join(f.name for f in fields(Listing))
            + ") VALUES %s",
            [(r["id"], SOURCE, *astuple(row)) for row in rows],
        )
        execute_values(
            cur,
            """INSERT INTO listing VALUES %s
            ON CONFLICT(source_id,source_listing_id) DO UPDATE SET
            first_seen=least(listing.first_seen,excluded.first_seen),
            last_seen=greatest(listing.last_seen,excluded.last_seen),
            page_id=CASE WHEN (excluded.last_seen,excluded.page_id)>(listing.last_seen,listing.page_id)
                         THEN excluded.page_id ELSE listing.page_id END""",
            [(SOURCE, key, r["id"], r["observed_at"], r["observed_at"]) for key in ids],
        )


def status(db):
    with db, db.cursor() as cur:
        cur.execute("SELECT count(*) FROM monthly_quota WHERE month=" + MONTH)
        used = cur.fetchone()[0]
        cur.execute(
            "SELECT id,status,started_at FROM run ORDER BY started_at DESC LIMIT 1"
        )
        return {"used": used, "limit": LIMIT, "latest": cur.fetchone()}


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
            """SELECT DISTINCT p.id::text, p.url, p.sha256 FROM page p
            JOIN observation o ON o.page_id=p.id
            WHERE (%s::uuid[] IS NULL OR run_id=ANY(%s::uuid[])) ORDER BY 1""",
            (runs, runs),
        )
        pages = cur.fetchall()
    if not pages:
        raise ValueError("archive_run_missing")
    for page_id, url, digest in pages:
        for root in roots:
            try:
                body = archive.read_body(root, digest)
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
