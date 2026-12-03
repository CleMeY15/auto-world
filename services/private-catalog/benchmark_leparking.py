"""Opt-in million-listing benchmark on a disposable, network-isolated PostgreSQL."""
import os
import time
from unittest import main

import catalog_reader as catalog
from test_leparking import apply_migration, fixtures, refresh

MIG = catalog.ROOT / "connectors/leparking/migrations"


def walk(plan, acc):
    if "Index Name" in plan:
        acc.add(plan["Index Name"])
    for child in plan.get("Plans", []):
        walk(child, acc)
    return acc


class Bench(fixtures.NativeMigrationTests):
    def check_contract(self, cur):
        cur.execute((MIG / "001.up.sql").read_text())
        cur.execute((MIG / "002.up.sql").read_text())
        t = time.monotonic()
        cur.execute("""SET search_path=aw_leparking,pg_catalog;
          SET max_parallel_workers_per_gather=0;
          SELECT setseed(0.42);
          INSERT INTO run VALUES (gen_random_uuid(),now(),'done');
          CREATE TEMP TABLE l AS
            SELECT n, upper(lpad(to_hex((n::bigint*2654435761) % 4294967296),8,'0')) AS id,
                   1+floor(random()*4)::int AS k, now() - random()*interval '60 days' AS ls,
                   (ARRAY['PEUGEOT','RENAULT','CITROEN','VOLKSWAGEN','BMW','MERCEDES','AUDI','TOYOTA','FORD','OPEL',
                          'FIAT','DACIA','NISSAN','SKODA','SEAT','KIA','HYUNDAI','VOLVO','MINI','MAZDA',
                          'SUZUKI','JEEP','LAND ROVER','PORSCHE','ALFA ROMEO','TESLA','DS','LEXUS','JAGUAR','FERRARI'])
                     [1+floor(30*power(random(),2.2))::int] AS brand,
                   'M' || floor(power(random(),2)*40)::int AS model,
                   random() AS r1, random() AS r2, random() AS unused_seed_draw
              FROM generate_series(1,1000000) n;
          CREATE TEMP TABLE o AS
            SELECT l.*, j, row_number() OVER () AS seq FROM l, generate_series(1,l.k) j;
          INSERT INTO page SELECT DISTINCT md5(j::text||'-'||(n/50)::text)::uuid, run.id, repeat('0',64),'x','x','GET',200,now(),0
            FROM o, run;
          INSERT INTO observation(page_id,source_id,source_listing_id,url,title,brand,model,price_eur,mileage_km,year,
                                  fuel,photos,original_url,country_code,country_name)
            SELECT md5(j::text||'-'||(n/50)::text)::uuid,'src_leparking_fr',id,'x',brand||' '||model||' finition',brand,model,
                   CASE WHEN random()<0.05 THEN NULL ELSE (1000+power(random(),3)*150000)::int END,
                   CASE WHEN random()<0.03 THEN NULL ELSE (random()*300000)::int END,
                   CASE WHEN random()<0.02 THEN NULL ELSE 1990+floor(random()*36)::int END,
                   (ARRAY['ESSENCE','DIESEL','HYBRIDE','ELECTRIQUE'])[1+floor(power(random(),1.5)*4)::int],
                   CASE WHEN r1<0.30 THEN NULL WHEN r1<0.35 THEN ARRAY['https://evil.example/x.jpg']
                        ELSE ARRAY['https://img.leparking.fr/p/'||id||'.jpg'] END,
                   CASE WHEN r2<0.85 THEN 'https://www.leparking.fr/tools/'||id||'/0/L/P.html'
                        WHEN r2<0.95 THEN 'https://www.leparking.fr/tools/'||id||'/0/D/P.html'
                        WHEN r2<0.99 THEN 'https://www.leparking.fr/tools/'||id||'/0/T/P.html' ELSE 'https://invalid.example/' END,
                   'FR','France'
              FROM o;
          INSERT INTO listing
            SELECT 'src_leparking_fr', id, md5(j::text||'-'||(n/50)::text)::uuid, ls - (k-1)*interval '10 days', ls FROM o WHERE j=k;
          ANALYZE""")
        print("data load s", round(time.monotonic() - t, 1), flush=True)
        cur.execute("SELECT (SELECT count(*) FROM aw_leparking.listing), (SELECT count(*) FROM aw_leparking.observation),"
                    " (SELECT count(*) FROM aw_leparking.listing WHERE last_seen > now()-interval '30 days')")
        print("listings, observations, fresh", cur.fetchone(), flush=True)
        t = time.monotonic()
        apply_migration(cur, MIG / "004.up.sql")
        print("004.up build s", round(time.monotonic() - t, 1), flush=True)
        cur.execute("""SELECT pg_relation_size('aw_leparking.catalog_current'),
                              pg_indexes_size('aw_leparking.catalog_current'),
                              pg_total_relation_size('aw_leparking.catalog_choices'),
                              pg_total_relation_size('aw_leparking.catalog_current'),version()""")
        print("projection heap, indexes, choices, total current bytes; server", cur.fetchone(), flush=True)
        t = time.monotonic()
        refresh(cur)
        print("concurrent refresh s", round(time.monotonic() - t, 1), flush=True)
        cur.execute("""CREATE ROLE af_rust_export_reader;
            GRANT USAGE ON SCHEMA aw_leparking TO af_rust_export_reader;
            GRANT SELECT ON aw_leparking.catalog_current, aw_leparking.catalog_choices TO af_rust_export_reader;
            SET ROLE af_rust_export_reader; SET search_path = pg_catalog""")
        grant = {"valid_from": "2020-01-01", "valid_until": "2100-01-01", "seconds": 2592000}
        cur.execute("SELECT 1")
        cases = [(s, {"sort": s}, "") for s in sorted(catalog.SORTS)]
        cases += [
            ("presence", {}, ""),
            ("cursor-deep", {"after": "lp-80000000"}, ""),
            ("peugeot-search-price", {"brand": "Peugeot", "sort": "price-asc", "hasPhotos": "1", "priceMax": "40000"}, "M2"),
            ("rare-brand-default", {"brand": "Ferrari"}, ""),
            ("rare-brand-km", {"brand": "Ferrari", "sort": "km-asc"}, ""),
            ("rare-brand-price", {"brand": "Ferrari", "sort": "price-asc"}, ""),
            ("brand+rare-model-price", {"brand": "Peugeot", "model": "M39", "sort": "price-asc"}, ""),
            ("brand+rare-model-default", {"brand": "Peugeot", "model": "M39"}, ""),
            ("q-rare-default", {}, "ferrari"),
            ("q-nomatch-default", {}, "zzzzqq"),
            ("q-nomatch-price", {"sort": "price-asc"}, "zzzzqq"),
            ("photos-price-desc", {"hasPhotos": "1", "sort": "price-desc"}, ""),
            ("narrow-price-default", {"priceMin": "149000", "priceMax": "149500"}, ""),
            ("narrow-price-km", {"priceMin": "149000", "priceMax": "149500", "sort": "km-asc"}, ""),
            ("fuel-elec-default", {"fuel": "Électrique"}, ""),
            ("yearMin2025-km", {"yearMin": "2025", "sort": "km-asc"}, ""),
            ("nomatch-brand", {"brand": "Bugatti"}, ""),
        ]
        cases.append(("brand-model-year", {"brand": "Ferrari", "model": "M39", "yearMin": "2025"}, ""))
        cur.execute("SET statement_timeout = 1000")
        for name, params, q in cases:
            sql, args = catalog.parking_statement("", 1 if name == "presence" else 21, q,
                                                  catalog.filter_params(params, catalog.PARKING_ID),
                                                  grant, presence=name == "presence")
            cur.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + sql, args)
            plan = cur.fetchone()[0][0]
            print(f"{name:28s} {plan['Execution Time']:10.3f} ms rows={plan['Plan'].get('Actual Rows')} "
                  f"idx={sorted(walk(plan['Plan'], set()))}", flush=True)
            with self.subTest(case=name):
                self.assertLess(plan["Execution Time"], 300)
            if name in os.environ.get("DUMP", "").split(","):
                cur.execute("EXPLAIN (ANALYZE, BUFFERS) " + sql, args)
                print("\n".join(r[0] for r in cur.fetchall()))


if __name__ == "__main__":
    main()
