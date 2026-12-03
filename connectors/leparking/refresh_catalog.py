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
        json.dumps(
            {"time": datetime.now(UTC).isoformat(), "status": status, **fields}
        ),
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
    args = parser.parse_args(argv)
    if not math.isfinite(args.max_lag_hours) or args.max_lag_hours < 0:
        parser.error("--max-lag-hours must be finite and nonnegative")
    log("started")
    stage = "connect"
    try:
        with closing(connect(args.service)) as refresh, refresh.cursor() as cur:
            with refresh:
                stage = "lock"
                cur.execute("SELECT pg_try_advisory_lock(211, 1)")
                if not cur.fetchone()[0]:
                    log("skipped_busy")
                    return 0
                durations = {}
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
            stage = "metrics"
            with (
                closing(connect(args.reader_service)) as reader,
                reader.cursor() as metrics,
            ):
                metrics.execute(
                    "SELECT collected, displayed, current_rows, choices_rows "
                    "FROM aw_leparking.catalog_refresh_metrics"
                )
                collected, displayed, current_rows, choices_rows = metrics.fetchone()
            lag = (
                (collected - displayed).total_seconds()
                if collected and displayed
                else None
            )
            stale = collected is not None and (
                lag is None or lag > args.max_lag_hours * 3600
            )
            log(
                "stale" if stale else "ok",
                lag_seconds=lag,
                durations_seconds=durations,
                current_rows=current_rows,
                choices_rows=choices_rows,
            )
            return 2 if stale else 0
    except psycopg2.Error as error:
        log(
            "error", stage=stage, sqlstate=error.pgcode, error_type=type(error).__name__
        )
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
