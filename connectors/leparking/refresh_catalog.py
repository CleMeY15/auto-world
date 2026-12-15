"""Hourly atomic refresh of the private Le Parking catalogue."""

import argparse
import json
import math
from contextlib import closing
from datetime import UTC, datetime
from time import monotonic

import psycopg2
from psycopg2 import sql


def log(status: str, **fields: object) -> None:
    print(
        json.dumps({"time": datetime.now(UTC).isoformat(), "status": status, **fields}),
        flush=True,
    )


def connect(service: str):
    return psycopg2.connect(
        service=service,
        connect_timeout=10,
        options="-c statement_timeout=10min -c lock_timeout=10s",
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--service", default="aw_leparking_refresher")
    parser.add_argument("--reader-service", default="aw_leparking_reader")
    parser.add_argument("--max-lag-hours", type=float, default=8)
    parser.add_argument("--max-collection-age-hours", type=float, default=48)
    args = parser.parse_args(argv)
    for hours in (args.max_lag_hours, args.max_collection_age_hours):
        if not math.isfinite(hours) or hours < 0:
            parser.error("hour thresholds must be finite and nonnegative")
    log("started")
    stage = "connect"
    outcome = "ok"
    fields: dict[str, object] = {}
    durations: dict[str, float] = {}
    locked = False
    try:
        with closing(connect(args.service)) as refresh:
            with refresh, refresh.cursor() as cur:
                stage = "lock"
                cur.execute("SELECT pg_try_advisory_lock(211, 2)")
                locked = cur.fetchone()[0]
                if not locked:
                    outcome = "skipped_busy"
                else:
                    for view in ("catalog_current", "catalog_choices"):
                        stage = view
                        start = monotonic()
                        cur.execute(
                            sql.SQL("REFRESH MATERIALIZED VIEW CONCURRENTLY {}").format(
                                sql.Identifier("aw_leparking", view)
                            )
                        )
                        durations[view] = round(monotonic() - start, 3)
                    stage = "commit"
            if locked:
                # A concurrent refresh rewrites changed rows and clears their
                # visibility bits. Without VACUUM, the country count of the
                # private reader falls back from an index-only scan to a full
                # scan of the view. VACUUM refuses to run inside a
                # transaction; the session advisory lock is still held here.
                stage = "vacuum"
                refresh.autocommit = True
                with refresh.cursor() as cur:
                    start = monotonic()
                    cur.execute(
                        "VACUUM (ANALYZE) "
                        "aw_leparking.catalog_current, aw_leparking.catalog_choices"
                    )
                    durations["vacuum"] = round(monotonic() - start, 3)
    except psycopg2.Error as error:
        outcome = "error"
        fields.update(
            stage=stage, sqlstate=error.pgcode, error_type=type(error).__name__
        )

    fields.update(refresh_status=outcome, durations_seconds=durations)
    try:
        with (
            closing(connect(args.reader_service)) as reader,
            reader.cursor() as metrics,
        ):
            metrics.execute(
                "SELECT collected, displayed, current_rows, choices_rows, now() "
                "FROM aw_leparking.catalog_refresh_metrics"
            )
            collected, displayed, current_rows, choices_rows, now = metrics.fetchone()
    except psycopg2.Error as error:
        log("metrics_error", metrics_sqlstate=error.pgcode, **fields)
        return 5

    lag = (collected - displayed).total_seconds() if collected and displayed else None
    age = (now - collected).total_seconds() if collected else None
    fields.update(
        collected=collected.isoformat() if collected else None,
        collection_age_seconds=age,
        lag_seconds=lag,
        current_rows=current_rows,
        choices_rows=choices_rows,
    )
    if age is None or age > args.max_collection_age_hours * 3600:
        log("collection_stale", **fields)
        return 4
    if lag is None or lag > args.max_lag_hours * 3600:
        log("stale", **fields)
        return 3
    log(outcome, **fields)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
