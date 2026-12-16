"""TASK-0227. Run with AUTOFIND_TEST_POSTGRES_IMAGE set to a local PostgreSQL 17 image."""
from datetime import datetime, timedelta, timezone
from random import Random
from statistics import median
from time import perf_counter
from unittest import main

import catalog_reader as catalog
from test_leparking import fixtures, history_schema


LISTINGS = 2_000_000
BATCH = 100_000
SAMPLES = 1000


class HistoryBenchmark(fixtures.NativeMigrationTests):
    def check_contract(self, cur):
        self.assertEqual(cur.connection.server_version // 10000, 17)
        history_schema(cur)
        cur.execute("SHOW server_version")
        print("PostgreSQL", cur.fetchone()[0], flush=True)
        # Three captures per listing, 25 listings per page. Bound the FK trigger queue per batch.
        cur.execute("""INSERT INTO page
            SELECT md5(i::text)::uuid, run.id, repeat('0',64), 'x','x','GET',200,
                   now() - (3 - i %% 3) * interval '4 days', 0
            FROM run CROSS JOIN generate_series(0, %s - 1) i""", (3 * LISTINGS // 25,))
        for first in range(0, LISTINGS, BATCH):
            bounds = (first, first + BATCH - 1)
            cur.execute("""INSERT INTO observation
                    (page_id,source_id,source_listing_id,url,title,price_eur,original_url)
                SELECT md5((i / 25 * 3 + j)::text)::uuid, 'src_leparking_fr', lpad(i::text,8,'0'),
                       'x','Voiture', 20000 + i %% 10000 - 500 * j,
                       'https://www.leparking.fr/tools/' || lpad(i::text,8,'0') || '/0/T/P.html'
                FROM generate_series(%s, %s) i CROSS JOIN generate_series(0,2) j""", bounds)
            cur.execute("""INSERT INTO listing(source_id,source_listing_id,page_id,first_seen,last_seen)
                SELECT 'src_leparking_fr', lpad(i::text,8,'0'), md5((i / 25 * 3 + 2)::text)::uuid,
                       p.observed_at, p.observed_at + interval '8 days'
                FROM generate_series(%s, %s) i JOIN page p ON p.id=md5((i / 25 * 3)::text)::uuid""", bounds)
            if (first + BATCH) % 500_000 == 0:
                print("loaded", first + BATCH, flush=True)
        cur.execute("ANALYZE aw_leparking.observation, aw_leparking.page, aw_leparking.listing")
        cur.execute("REFRESH MATERIALIZED VIEW aw_leparking.catalog_current")
        cur.execute("ANALYZE aw_leparking.catalog_current")
        cur.execute("""SELECT (SELECT count(*) FROM listing), (SELECT count(*) FROM observation),
                       (SELECT count(*) FROM catalog_current WHERE eligible)""")
        counts = cur.fetchone()
        self.assertEqual(counts, (LISTINGS, 3 * LISTINGS, LISTINGS))
        print("listings=%d observations=%d eligible=%d" % counts, flush=True)

        cur.execute("SET ROLE af_rust_export_reader; SET search_path=pg_catalog; SET statement_timeout=300")
        now = datetime.now(timezone.utc)
        grant = dict(valid_from=now - timedelta(days=30), valid_until=now + timedelta(days=1), seconds=8 * 86400)
        sql, args = catalog.parking_history_statement("lp-00000000", grant)
        cur.execute("EXPLAIN (COSTS OFF) " + sql, args)
        scans = " | ".join(line.strip() for line, in cur.fetchall() if "Scan" in line)
        print(scans, flush=True)
        self.assertIn("observation_listing_history", scans)
        samples = []
        for i in Random(227).sample(range(LISTINGS), SAMPLES):
            args["listing_id"] = f"{i:08}"
            start = perf_counter()
            cur.execute(sql, args)
            rows = cur.fetchall()
            samples.append(1000 * (perf_counter() - start))
            self.assertEqual([row[3] for row in rows], [20000 + i % 10000 - 500 * j for j in (2, 1, 0)])
        p95 = sorted(samples)[95 * SAMPLES // 100 - 1]
        print(f"SQL n={len(samples)} p50={median(samples):.3f}ms p95={p95:.3f}ms max={max(samples):.3f}ms",
              flush=True)
        self.assertLess(p95, 300)


if __name__ == "__main__":
    main()
