"""Read-only sweep alert, independent of the collector process."""

import argparse
from contextlib import closing

import psycopg2

from refresh_catalog import log


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--service", default="aw_leparking_reader")
    args = parser.parse_args()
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
        cur.execute("""SELECT last_result,latest_start,
            (now()-latest_start>interval '96 hours' OR coalesce(last_late,false)),
            now()-coalesce(last_covered_finish,first_start)>interval '96 hours'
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
