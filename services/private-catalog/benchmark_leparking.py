"""Opt-in million-row EXPLAIN against the isolated PostgreSQL integration fixture."""
import json
from unittest import main

import catalog_reader as catalog
from test_leparking import fixtures, schema


class Plans(fixtures.NativeMigrationTests):
    def check_contract(self, cur):
        schema(cur)
        cur.execute("""INSERT INTO page
            SELECT md5(n::text)::uuid,run.id,repeat('0',64),'x','x','GET',200,now(),0
              FROM run, generate_series(0,19999) n;
            INSERT INTO observation(page_id,source_id,source_listing_id,url,title,brand,model,
                price_eur,mileage_km,year,photos,original_url)
            SELECT md5(((n-1)/50)::text)::uuid,'src_leparking_fr',values_.id,'x',brand || ' ' || model,brand,model,
                1000+n%67000,n%320000,1980+n%46,
                CASE WHEN n%3<>0 THEN ARRAY['https://img.leparking.fr/example.jpg'] END,
                'https://www.leparking.fr/tools/' || values_.id || '/0/L/P.html'
            FROM generate_series(1,1000000) n,
                LATERAL (SELECT lpad(n::text,8,'0') id,
                    CASE WHEN n%5=0 THEN 'Peugeot' ELSE 'Autre' END brand,
                    CASE WHEN n%7=0 THEN '208' ELSE 'Autre' END model) values_;
            INSERT INTO listing SELECT source_id,source_listing_id,page_id, now()-interval '31 days',
                now()-(source_listing_id::int%864000)*interval '1 second' FROM observation;
            INSERT INTO observation(page_id,source_id,source_listing_id,url,title)
              SELECT md5((((source_listing_id::int-1)/50+1)%20000)::text)::uuid,source_id,source_listing_id,url,'ancienne'
                FROM observation WHERE source_listing_id::int % 10=0;
            ANALYZE listing; ANALYZE observation;
            CREATE ROLE af_rust_export_reader;
            GRANT USAGE ON SCHEMA aw_leparking TO af_rust_export_reader;
            GRANT SELECT ON aw_leparking.catalogue TO af_rust_export_reader;
            SET ROLE af_rust_export_reader;
            SET search_path = pg_catalog""")
        grant = {"valid_from": "2020-01-01", "valid_until": "2100-01-01", "seconds": 2592000}
        cases = [(sort, {"sort": sort}) for sort in sorted(catalog.SORTS)]
        cases += [("presence", {}), ("cursor", {"after": "lp-00500000"}),
                  ("filtered", {"brand": "Peugeot", "sort": "price-asc", "hasPhotos": "1"})]
        for name, params in cases:
            sql, args = catalog.parking_statement("", 1 if name == "presence" else 21,
                "208" if name == "filtered" else "", catalog.filter_params(params, catalog.PARKING_ID),
                grant, presence=name == "presence")
            cur.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + sql, args)
            plan = cur.fetchone()[0][0]
            print(name, plan["Execution Time"], "ms", json.dumps(plan["Plan"]), flush=True)
            with self.subTest(case=name):
                self.assertLess(plan["Execution Time"], 300)


if __name__ == "__main__":
    main()
