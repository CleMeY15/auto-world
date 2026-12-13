"""Sweep health check and optional expiry while the collector is stopped."""

import argparse
from contextlib import closing

import psycopg2

import storage
from refresh_catalog import log


def expire_when_idle(service):
    with closing(
        psycopg2.connect(
            service=service,
            connect_timeout=8,
            options="-c search_path=aw_leparking,pg_catalog -c statement_timeout=60s",
        )
    ) as db:
        log("expiry", withdrawn=storage.withdraw_expired(db, idle_only=True))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--service", default="aw_leparking_reader")
    parser.add_argument(
        "--expire-service", help="writer service for hourly offline expiry"
    )
    args = parser.parse_args()
    if args.expire_service:
        expire_when_idle(args.expire_service)
    with (
        closing(
            psycopg2.connect(
                service=args.service,
                connect_timeout=8,
                options="-c statement_timeout=10s",
            )
        ) as db,
        db.cursor() as cur,
    ):
        # A pass starts 96 h after the previous start: allow one hour of start
        # slack, and 24 h of drift between two pass durations for coverage.
        cur.execute("""SELECT last_result,latest_start,
            (now()-latest_start>interval '97 hours' OR coalesce(last_late,false)),
            now()-coalesce(last_covered_finish,first_start)>interval '120 hours'
            FROM aw_leparking.sweep_health""")
        result, start, overdue, stale = cur.fetchone()
    if not start or overdue or result == "partial" or stale:
        log("cycle_alert", overdue=overdue, last_result=result, coverage_stale=stale)
        return 3
    log("cycle_ok", last_result=result)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except psycopg2.Error as error:
        log("metrics_error", sqlstate=error.pgcode)
        raise SystemExit(5) from None
