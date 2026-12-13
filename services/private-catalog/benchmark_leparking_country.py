"""TASK-0221. Reproduce with the disposable PostgreSQL image used by test_leparking."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import median
import tempfile
from time import perf_counter
from unittest import main
from unittest.mock import patch

import catalog_reader as catalog
from test_leparking import apply_migration, fixtures, schema


class CountryBenchmark(fixtures.NativeMigrationTests):
    def check_contract(self, cur):
        schema(cur)
        cur.execute("""CREATE ROLE aw_leparking_reader;
            CREATE ROLE aw_leparking_writer;
            CREATE ROLE af_rust_export_reader LOGIN;
            GRANT USAGE ON SCHEMA aw_leparking TO af_rust_export_reader;
            GRANT SELECT ON aw_leparking.catalog_choices,aw_leparking.catalog_current TO af_rust_export_reader""")
        for version in ("006", "007", "008"):
            apply_migration(cur, catalog.ROOT / f"connectors/leparking/migrations/{version}.up.sql")
        # Supplied distribution totals 799,988. Allocate the remaining 12 to FR.
        cur.execute("""INSERT INTO observation(page_id,source_id,source_listing_id,url,title,brand,model,
                    price_eur,year,country_code,region,original_url)
            SELECT page.id, 'src_leparking_fr', offer.id, 'x', 'Voiture ' || n, 'Marque ' || n % 50,
                'Modèle ' || n % 120, 5000 + n % 70000, 2022,
                CASE WHEN n<=1 THEN 'LT' WHEN n<=3 THEN 'NL' WHEN n<=5 THEN 'BE'
                     WHEN n<=10 THEN 'ES' WHEN n<=669 THEN 'IT' WHEN n<=2017 THEN 'DE' ELSE 'FR' END,
                CASE WHEN n<=765336 THEN 'Région' END,
                'https://www.leparking.fr/tools/' || offer.id || '/0/T/P.html'
            FROM page CROSS JOIN generate_series(1,800000) n
            CROSS JOIN LATERAL (SELECT upper(lpad(to_hex(n::bigint*2654435761 % 4294967296),8,'0')) id) offer;
            INSERT INTO listing SELECT source_id,source_listing_id,page_id,now(),now() FROM observation;
            REFRESH MATERIALIZED VIEW aw_leparking.catalog_current;
            REFRESH MATERIALIZED VIEW aw_leparking.catalog_choices;""")
        cur.execute("VACUUM ANALYZE aw_leparking.catalog_current")
        cur.execute("ANALYZE aw_leparking.catalog_choices")
        cur.execute("SHOW server_version")
        print("PostgreSQL", cur.fetchone()[0], flush=True)
        now = datetime.now(timezone.utc)
        grant = dict(valid_from=(now - timedelta(days=1)).isoformat(), valid_until=(now + timedelta(days=1)).isoformat(), seconds=86400)
        with tempfile.TemporaryDirectory() as temp:
            config = Path(temp) / "pg_service.conf"
            config.write_text("[af_rust_export_reader]\nuser=af_rust_export_reader\ndbname=autoworld\nhost=" + cur.connection.info.host + "\n")
            with patch.dict("os.environ", PGSERVICEFILE=str(config)), patch.object(catalog, "parking_grant", return_value=grant):
                for code in ("", "FR", "DE"):
                    params = catalog.filter_params({}, catalog.PARKING_ID)
                    params["pays"] = [code] if code else []
                    for metric, facet in (("page SQL", False), ("facet SQL", True), ("full reader", None)):
                        samples = []
                        sql, args = catalog.parking_statement("", 21, "", params, grant, country_facet=facet)
                        if facet is not None:
                            cur.execute("EXPLAIN (COSTS OFF) " + sql, args)
                            print(" | ".join(row[0].strip() for row in cur.fetchall() if "Scan" in row[0]), flush=True)
                        for i in range(26):
                            start = perf_counter()
                            if facet is None:
                                status, page = catalog.read(catalog.PARKING, "pays=" + code if code else "")
                                self.assertEqual(status, "200 OK")
                                self.assertEqual(len(page["items"]), 20)
                                self.assertEqual(sum(r["total"] for r in page["countries"]), 800000)
                            else:
                                cur.execute(sql, args)
                                cur.fetchall()
                            if i:
                                samples.append(1000 * (perf_counter() - start))
                        print(f"{code or 'all'} {metric}: median={median(samples):.2f} p95={sorted(samples)[23]:.2f} ms", flush=True)


if __name__ == "__main__":
    main()
