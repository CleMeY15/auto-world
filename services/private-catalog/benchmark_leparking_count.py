"""Measure selective counts over 300,000 eligible rows on disposable PostgreSQL.

From services/private-catalog with postgres:17 available locally:
    AUTOFIND_TEST_POSTGRES_IMAGE=postgres:17 python3 benchmark_leparking_count.py
"""
from datetime import datetime, timedelta, timezone
from statistics import median
from time import perf_counter
from unittest import main

from psycopg2.errors import QueryCanceled

import catalog_reader as catalog
from test_leparking import fixtures, schema


class CountBenchmark(fixtures.NativeMigrationTests):
    def check_contract(self, cur):
        schema(cur)
        cur.execute("""
            ALTER MATERIALIZED VIEW aw_leparking.catalog_current RENAME TO shape;
            CREATE TABLE aw_leparking.catalog_current (LIKE aw_leparking.shape);
            INSERT INTO aw_leparking.catalog_current
                (source_listing_id, title, last_seen, eligible, color_key, price_eur)
            SELECT lpad(i::text, 8, '0'), repeat(md5(i::text), 5), now(), true,
                   CASE WHEN i = 299999 THEN 'rare' ELSE 'bleu' END, 1000 + i % 60000
            FROM generate_series(1, 300000) i;
            ANALYZE aw_leparking.catalog_current;
            SET statement_timeout = 300
        """)
        now = datetime.now(timezone.utc)
        grant = dict(valid_from=now - timedelta(days=1), valid_until=now + timedelta(days=1), seconds=86400)
        for criteria, expected in [({"color": "Rare"}, 1), ({"priceMin": "60999", "priceMax": "60999"}, 5)]:
            filters = catalog.filter_params(criteria, catalog.PARKING_ID)
            sql, args = catalog.parking_statement("", 10001, "", filters, grant, counting=True)
            durations = []
            timeouts = 0
            for _ in range(25):
                start = perf_counter()
                try:
                    cur.execute(sql, args)
                    self.assertEqual(cur.fetchone(), (expected,))
                except QueryCanceled:
                    timeouts += 1
                durations.append((perf_counter() - start) * 1000)
            print(f"{criteria} median={median(durations):.2f}ms p95={sorted(durations)[23]:.2f}ms "
                  f"max={max(durations):.2f}ms timeouts={timeouts}/25", flush=True)
            with self.subTest(criteria=criteria):
                self.assertEqual(timeouts, 0)


if __name__ == "__main__":
    main()
