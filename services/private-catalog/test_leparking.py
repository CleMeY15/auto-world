"""Both readers exercised on a local disposable PostgreSQL socket."""
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from io import StringIO
import json
import multiprocessing
import os
import sys
import subprocess
import tempfile
import unicodedata
from unittest import TestCase
from unittest.mock import patch

import psycopg2

import catalog_reader as catalog
from test_catalog_reader import call

sys.path.insert(0, str(catalog.PROJECTION.parent))
import test_native_migration as fixtures


def apply_migration(cur, path):
    socket = cur.connection.info.host
    subprocess.run(["docker", "run", "--rm", "-i", "--network", "none", "--pull", "never",
                    "-e", "PGOPTIONS=-c lock_timeout=3s", "-v", f"{socket}:/socket", os.environ["AUTOFIND_TEST_POSTGRES_IMAGE"],
                    "psql", "-v", "ON_ERROR_STOP=1", "-Xq", "-h", "/socket", "-U", "postgres", "-d", "autoworld"],
                   input=path.read_bytes(), check=True)


def refresh(cur):
    cur.execute("BEGIN; REFRESH MATERIALIZED VIEW CONCURRENTLY aw_leparking.catalog_current; "
                "REFRESH MATERIALIZED VIEW CONCURRENTLY aw_leparking.catalog_choices; COMMIT")


def schema(cur):
    root = catalog.ROOT / "connectors/leparking/migrations"
    for filename in ["001.up.sql", "002.up.sql"]:
        cur.execute((root / filename).read_text())
    plan = root / "003.up.sql"
    if plan.exists():
        cur.execute(plan.read_text())
    # A collector transaction holding write locks must not block catalogue migration.
    with closing(psycopg2.connect(host=cur.connection.info.host, dbname="autoworld", user="postgres")) as writer:
        with writer.cursor() as locks:
            locks.execute("LOCK TABLE aw_leparking.observation, aw_leparking.listing IN ROW EXCLUSIVE MODE")
            for filename in ["004.up.sql", "004.down.sql", "004.up.sql", "004.up.sql"]:
                apply_migration(cur, root / filename)
    cur.execute("""SET search_path=aw_leparking,pg_catalog;
        INSERT INTO run VALUES (gen_random_uuid(),now(),'done');
        INSERT INTO page SELECT gen_random_uuid(),id,repeat('0',64),'x','x','GET',200,now(),0 FROM run""")


class ParkingTests(fixtures.NativeMigrationTests):
    def check_contract(self, cur):
        schema(cur)
        cur.execute("""CREATE ROLE af_rust_export_reader LOGIN;
            INSERT INTO observation(page_id,source_id,source_listing_id,url,title,year,mileage_km,
              price_eur,fuel,country_code,photos,original_url)
            SELECT page.id,'src_leparking_fr',v.id,'x','Électrique',2023,45000,price,'ELECTRIQUE','FR',
              ARRAY['https://cloud.leparking.fr/test.jpg','https://img.leparking.fr/a/../b','https://img.leparking.fr/<x>'],
              'https://www.leparking.fr/tools/' || v.id || '/0/T/P.html'
            FROM page CROSS JOIN (VALUES ('AAAAAAAA',20000), ('BBBBBBBB',20000), ('CCCCCCCC',null::int)) v(id,price);
            INSERT INTO listing SELECT source_id,source_listing_id,page_id,now(),now() FROM observation;
            GRANT USAGE ON SCHEMA aw_leparking TO af_rust_export_reader;
            GRANT SELECT ON aw_leparking.catalog_choices,aw_leparking.catalog_current TO af_rust_export_reader""")
        cur.execute("""UPDATE observation SET brand=CASE WHEN source_listing_id='CCCCCCCC' THEN 'Donkervoort' ELSE 'Citroen' END,model='C3',category='CITADINE',gearbox='-'""")
        for role in ["aw_leparking_reader", "aw_leparking_writer"]:
            cur.execute("SELECT FROM pg_roles WHERE rolname=%s", (role,))
            if cur.fetchone() is None:
                cur.execute("CREATE ROLE " + role)
        for migration in ["006.up.sql", "007.up.sql", "008.up.sql", "008.down.sql", "008.up.sql", "008.up.sql", "009.up.sql"]:
            apply_migration(cur, catalog.ROOT / "connectors/leparking/migrations" / migration)
        cur.execute("""INSERT INTO taxonomy_site(brand,brand_display,model,brand_slug)
          VALUES ('Citroen','Citroën','C3','citroen'), ('TEST BRAND','Test/Brand','4×4','test-brand')""")
        cur.execute("""UPDATE observation SET region='  Île-de-France  ' WHERE source_listing_id='AAAAAAAA';
            UPDATE observation SET country_code='DE',region=' - ' WHERE source_listing_id='BBBBBBBB';
            UPDATE observation SET country_code='ZZ',country_name='France' WHERE source_listing_id='CCCCCCCC'""")
        refresh(cur)
        cur.execute("DROP INDEX aw_leparking.current_fuel")
        with self.assertRaises(psycopg2.errors.UniqueViolation):
            cur.execute("CREATE UNIQUE INDEX CONCURRENTLY current_fuel ON aw_leparking.catalog_current(fuel_key)")
        def index_valid():
            cur.execute("SELECT indisvalid FROM pg_index WHERE indexrelid='aw_leparking.current_fuel'::regclass")
            return cur.fetchone()[0]
        self.assertFalse(index_valid())
        apply_migration(cur, catalog.ROOT / "connectors/leparking/migrations/004.up.sql")
        self.assertTrue(index_valid())
        marks = "".join(chr(i) for i in range(sys.maxunicode + 1)
                        if unicodedata.category(chr(i)).startswith("M"))
        for sample in ("Él\u1ab0ectrique", "a" + marks + "Z"):
            cur.execute("SELECT aw_leparking.catalog_fold(%s)", (sample,))
            self.assertEqual(cur.fetchone()[0], catalog.fold_search(sample))
        now = datetime.now(timezone.utc)
        grant = {"valid_from": (now - timedelta(days=1)).isoformat(),
                 "valid_until": (now + timedelta(days=1)).isoformat(), "seconds": 86400}
        with tempfile.TemporaryDirectory() as temp:
            config = Path(temp) / "pg_service.conf"
            config.write_text("[af_rust_export_reader]\nuser=af_rust_export_reader\ndbname=autoworld\nhost="
                              + cur.connection.info.host + "\n")
            with patch.dict(os.environ, PGSERVICEFILE=str(config)), patch.object(catalog, "parking_grant", return_value=grant):
                def page(query):
                    status, payload = catalog.read(catalog.PARKING, query)
                    self.assertEqual(status, "200 OK")
                    return payload
                query = "sort=price-desc&limit=1&q=electrique&yearMin=2020&kmMax=50000&hasPhotos=1&fuel=%C3%89lectrique"
                first = page(query)
                self.assertEqual(first["countries"], [{"country": "DE", "total": 1}, {"country": "FR", "total": 1}])
                for criteria in ("pays=fr", "pays=ZZ", "pays=DE&pays=DE", "pays=", "pays=XX%27%20OR%201=1",
                                 "&".join(["pays=FR"] * 250)):
                    self.assertEqual(catalog.read(catalog.PARKING, criteria)[0], "400 Bad Request")
                for code, region in [("FR", "Île-de-France"), ("DE", None)]:
                    result = page("pays=" + code + "&brand=Citroen&model=C3&priceMax=20000")
                    self.assertEqual(len(result["items"]), 1)
                    self.assertEqual(result["countries"], first["countries"])
                    listing = result["items"][0]
                    self.assertEqual((listing["country"], listing["region"]), (code, region))
                    self.assertEqual(catalog.read(catalog.PARKING + "/" + listing["source_listing_id"], "")[1], listing)
                self.assertIsNone(page("brand=Donkervoort")["items"][0]["country"])
                self.assertEqual(page("brand=Donkervoort")["countries"], [])
                self.assertEqual(page("pays=IT")["items"], [])
                self.assertEqual(first["modelsByBrand"], {})
                self.assertEqual(first["brands"], ["Citroën", "Donkervoort", "Test/Brand"])
                self.assertEqual(catalog.read(catalog.PARKING + "/models", "brand=Test%2FBrand")[1], {"models": ["4×4"]})
                for criteria in ("pays=FR&pays=DE", "pays=IT", "pays=DE&priceMax=19500", "brand=Test%2FBrand", query.replace("limit=1&", ""), "brand=Citro%C3%ABn&model=c3"):
                    self.assertEqual(catalog.read(catalog.PARKING + "/count", criteria)[1],
                                     {"count": len(page(criteria)["items"]), "capped": False})
                self.assertEqual(first["filterOptions"]["body"], ["Citadine"])
                self.assertEqual(first["filterOptions"]["gearbox"], [])
                self.assertEqual(len(page("brand=Citro%C3%ABn&model=c3")["items"]), 2)
                self.assertEqual(len(page("brand=Donkervoort")["items"]), 1)
                row = first["items"][0]
                self.assertEqual(row["images"], ["https://cloud.leparking.fr/test.jpg"])
                self.assertEqual(row["source_listing_id"], "lp-AAAAAAAA")
                self.assertEqual(row["country"], "FR")
                self.assertEqual(catalog.read(catalog.PARKING + "/presence", "")[1], {"present": True})
                self.assertEqual(catalog.read(catalog.PARKING + "/lp-XXXXXXXX", "")[0], "404 Not Found")
                second = page(query + "&after=" + first["next_cursor"])
                third = page(query + "&after=" + second["next_cursor"])
                self.assertEqual(third["items"][0]["source_listing_id"], "lp-CCCCCCCC")
                self.assertIsNone(third["next_cursor"])
                self.assertEqual(page("priceMin=30000")["items"], [])
                self.assertEqual(page("firstOwner=1")["items"], [])
                self.assertEqual(catalog.read(catalog.PARKING + "/lp-AAAAAAAA", "")[0], "200 OK")
                grant.update(valid_from=(now - timedelta(days=30)).isoformat(), seconds=8 * 86400)
                cur.execute("""UPDATE aw_leparking.listing SET first_seen=now()-interval '10 days',
                    last_seen=now()-CASE source_listing_id WHEN 'AAAAAAAA' THEN interval '191 hours'
                       ELSE interval '193 hours' END""")
                refresh(cur)
                self.assertEqual([r["source_listing_id"] for r in page("")["items"]], ["lp-AAAAAAAA"])
                self.assertEqual(catalog.read(catalog.PARKING + "/lp-BBBBBBBB", "")[0], "404 Not Found")
                cur.execute("REVOKE SELECT ON aw_leparking.catalog_current FROM af_rust_export_reader")
                with self.assertRaises(catalog.CatalogUnavailable):
                    page("")


def history_schema(cur):
    schema(cur)
    cur.execute("""CREATE ROLE aw_leparking_reader;
        CREATE ROLE aw_leparking_writer;
        CREATE ROLE aw_leparking_refresher;
        CREATE ROLE af_rust_export_reader LOGIN;
        GRANT USAGE ON SCHEMA aw_leparking TO af_rust_export_reader;
        GRANT SELECT ON aw_leparking.catalog_current TO af_rust_export_reader""")
    for version in range(5, 11):
        apply_migration(cur, catalog.ROOT / f"connectors/leparking/migrations/{version:03}.up.sql")


class HistoryTests(fixtures.NativeMigrationTests):
    def check_contract(self, cur):
        history_schema(cur)
        cur.execute("ALTER ROLE af_rust_export_reader SET timezone = 'Europe/Paris'")
        now = datetime.now(timezone.utc).replace(microsecond=120000)
        start = now - timedelta(days=14)
        last = now - timedelta(hours=1)
        grant = dict(valid_from=start.isoformat(), valid_until=(now + timedelta(days=1)).isoformat(),
                     seconds=8 * 86400)

        def capture(key, prices, *, first=start, seen=last, eligible=True):
            for i, price in enumerate(prices):
                cur.execute("""INSERT INTO page
                    SELECT gen_random_uuid(),id,repeat('0',64),'x','x','GET',200,%s,0 FROM run RETURNING id""",
                            (first + timedelta(hours=i),))
                page_id = cur.fetchone()[0]
                cur.execute("""INSERT INTO observation
                    (page_id,source_id,source_listing_id,url,title,price_eur,old_price_eur,original_url)
                    VALUES (%s,'src_leparking_fr',%s,'x','test',%s,99999,%s)""",
                            (page_id, key, price, f"https://www.leparking.fr/tools/{key}/0/T/P.html" if eligible else None))
            cur.execute("""INSERT INTO listing(source_id,source_listing_id,page_id,first_seen,last_seen)
                VALUES ('src_leparking_fr',%s,%s,%s,%s)""", (key, page_id, first, seen))

        capture("00000001", [18900, 18900, 17500])
        capture("00000002", [None, None, 100, None, None, 100])
        capture("00000003", [5000] * 70)
        capture("00000004", list(range(1, 61)))
        capture("00000005", [10, 10, 20], first=start - timedelta(hours=1))
        capture("00000006", [10], eligible=False)
        capture("00000007", [10], seen=now - timedelta(hours=193))
        capture("00000008", [10])
        capture("00000009", [10], seen=now + timedelta(hours=1))
        capture("00000010", [10], first=start - timedelta(hours=1))
        capture("00000011", list(range(1, 51)) + [50] * 5)
        capture("00000012", [100])
        refresh(cur)
        # Withdraw before the next refresh. The stale detail must not keep history visible.
        cur.execute("UPDATE listing SET withdrawn_at=now() WHERE source_listing_id='00000008'")
        # A lower UUID at the same instant loses to the published page (ADR-0045).
        # The next capture is newer than the snapshot and must wait for refresh.
        cur.execute("""INSERT INTO page
            SELECT v.id::uuid, run.id, repeat('0',64),'x','x','GET',200,v.at,0 FROM run
            CROSS JOIN (VALUES (repeat('0',32), %s), (repeat('1',32), %s)) v(id,at);
            INSERT INTO observation(page_id,source_id,source_listing_id,url,title,price_eur)
            SELECT id,'src_leparking_fr','00000012','x','test',200 FROM page
            WHERE id IN (repeat('0',32)::uuid, repeat('1',32)::uuid)""", (start, now))
        with tempfile.TemporaryDirectory() as temp:
            config = Path(temp) / "pg_service.conf"
            config.write_text("[af_rust_export_reader]\nuser=af_rust_export_reader\ndbname=autoworld\nhost="
                              + cur.connection.info.host + "\n")
            with patch.dict(os.environ, PGSERVICEFILE=str(config), AUTOFIND_PRIVATE_CATALOG="1"), \
                    patch.object(catalog, "parking_grant", return_value=grant):
                self.check_history(cur, start, last)

    def check_history(self, cur, start, last):
        def history(number, expected="200 OK"):
            log = StringIO()
            status, body, headers = call(f"{catalog.PARKING}/lp-{number:08}/historique", **{"wsgi.errors": log})
            self.assertEqual(status, expected)
            self.assertEqual(headers["Cache-Control"], "private, no-store")
            reason = " reason=postgres_unavailable" if status.startswith("503") else ""
            self.assertRegex(log.getvalue(), rf"^parking_history status={status[:3]} duration_ms=\d+\.\d{{2}}{reason}\n\Z")
            return body

        def point(hour, price):
            return {"observed_at": (start + timedelta(hours=hour)).isoformat(), "price_eur": price}

        self.assertEqual(history(1), {"points": [point(0, 18900), point(2, 17500)],
                                     "first_seen": start.isoformat(), "last_seen": last.isoformat(), "truncated": False})
        self.assertEqual(history(2)["points"], [point(0, None), point(2, 100), point(3, None), point(5, 100)])
        self.assertEqual(history(3)["points"], [point(0, 5000)])
        recent = history(4)
        self.assertTrue(recent["truncated"])
        self.assertEqual(recent["points"], [point(i, i + 1) for i in range(10, 60)])
        self.assertEqual(history(5)["points"], [point(0, 10), point(1, 20)])
        status, unchanged, _ = call(catalog.PARKING + "/lp-00000010")
        self.assertEqual(status, "200 OK")
        self.assertEqual(history(10), {"points": [], "first_seen": unchanged["first_seen"],
                                       "last_seen": unchanged["observed_at"], "truncated": False})
        # A stale detail must not turn a withdrawal into a successful empty history.
        self.assertEqual(call(catalog.PARKING + "/lp-00000008")[0], "200 OK")
        self.assertEqual(history(8, "404 Not Found"), {"error": "not_found"})
        for number in (6, 7, 9, 999):
            with self.subTest(number=number):
                self.assertEqual(history(number, "404 Not Found"), {"error": "not_found"})
        boundary = history(11)
        self.assertFalse(boundary["truncated"])
        self.assertEqual(len(boundary["points"]), 50)
        self.assertEqual(history(12)["points"], [point(0, 100)])
        detail = catalog.PARKING + "/lp-00000001"
        with closing(psycopg2.connect(host=cur.connection.info.host, dbname="autoworld", user="postgres")) as db:
            with db.cursor() as lock:
                lock.execute("LOCK TABLE aw_leparking.observation IN ACCESS EXCLUSIVE MODE")
                self.assertEqual(history(1, "503 Service Unavailable"), {"error": "catalog_unavailable"})
                self.assertEqual(call(detail)[0], "200 OK")
        cur.execute("REVOKE SELECT ON price_history FROM af_rust_export_reader")
        self.assertEqual(history(1, "503 Service Unavailable"), {"error": "catalog_unavailable"})
        self.assertEqual(call(detail)[0], "200 OK")


class HistoryRoutingTests(TestCase):
    @patch.dict(os.environ, AUTOFIND_PRIVATE_CATALOG="1")
    def test_unavailable_log_uses_only_fixed_reason_codes(self):
        path = catalog.PARKING + "/lp-ABCD1234/historique"
        for error, reason in (("unexpected_database_identity", "unexpected_database_identity"),
                              ("leparking_publication_unavailable", "leparking_publication_unavailable"),
                              ("lp-ABCD1234 price=18900", "catalog_unavailable")):
            log = StringIO()
            with self.subTest(error=error), patch.object(catalog, "read", side_effect=catalog.CatalogUnavailable(error)):
                self.assertEqual(call(path, **{"wsgi.errors": log})[:2],
                                 ("503 Service Unavailable", {"error": "catalog_unavailable"}))
                self.assertRegex(log.getvalue(), rf"^parking_history status=503 duration_ms=\d+\.\d{{2}} reason={reason}\n\Z")

    @patch.dict(os.environ, AUTOFIND_PRIVATE_CATALOG="1")
    def test_request_boundary_and_timeout(self):
        path = catalog.PARKING + "/lp-ABCD1234/historique"
        with patch.object(catalog, "parking_grant", return_value={}) as grant, patch.object(
                catalog, "query_rows", side_effect=catalog.CatalogUnavailable("private")) as query:
            self.assertEqual(call(path, "limit=1")[:2], ("400 Bad Request", {"error": "invalid_query"}))
            self.assertEqual(call(path.replace("ABCD", "abcd"))[0], "404 Not Found")
            self.assertEqual(call(path, REQUEST_METHOD="POST")[0], "405 Method Not Allowed")
            self.assertEqual(call(path, HTTP_HOST="example.org")[0], "403 Forbidden")
            grant.assert_not_called()
            self.assertEqual(call(path)[:2], ("503 Service Unavailable", {"error": "catalog_unavailable"}))
            self.assertEqual(query.call_args.kwargs["timeout_ms"], 300)


class GrantTests(TestCase):
    def test_invalid_taxonomy_labels_are_filtered_once(self):
        for invalid in ("", None, 42, False, [], "Clio\u200b", "<", ">", "Clio\t", "Clio\u00ad", "x" * 101):
            with self.subTest(invalid=invalid):
                rows = [dict(source="site", brand_display="Renault", brand_key="renault", model=invalid, model_key="bad"),
                        dict(source="site", brand_display=invalid, brand_key="bad", model="Valid", model_key="valid")]
                with patch.object(catalog, "_taxonomy_cache", None), patch.object(
                        catalog, "parking_grant", return_value={}), patch.object(catalog, "parking_rows", return_value=[]), patch.object(
                        catalog, "query_rows", side_effect=[rows, [], [], [], []]) as query, self.assertLogs(catalog.LOG) as logs:
                    for _ in range(2):
                        status, payload = catalog.read(catalog.PARKING, "brand=Renault")
                        self.assertEqual(status, "200 OK")
                        self.assertEqual(payload["brands"], ["Renault"])
                        self.assertEqual(payload["modelsByBrand"], {"Renault": []})
                    self.assertEqual(query.call_count, 5)
                    self.assertEqual([r.getMessage() for r in logs.records], ["parking_taxonomy_rejected rows=2"])

    def test_brand_limit(self):
        for size in (1000, 1001, 1024, 1026):
            rows = [dict(source="site" if n == 0 else "listing", brand_display=str(n),
                         brand_key=str(n), model="M", model_key="m") for n in range(size)]
            counts = [dict(brand_key=str(n), total=n) for n in range(size)]
            with self.subTest(size=size), patch.object(catalog, "_taxonomy_cache", None), patch.object(
                    catalog, "query_rows", side_effect=[rows, counts]) as query, patch.object(catalog.LOG, "warning") as warn:
                brands, models, keys = catalog.parking_taxonomy({})
                expected = set(map(str, range(size))) - ({"1", "2"} if size > 1024 else set())
                for mapping in (brands, models, keys):
                    self.assertEqual(set(mapping), expected)
                self.assertEqual(warn.call_count, int(size > 1000))
                self.assertEqual(query.call_count, 1 + int(size > 1024))

    def test_process_contention_and_release_on_exception(self):
        ctx = multiprocessing.get_context("fork")
        entered, release = ctx.Event(), ctx.Event()
        path = catalog.PARKING + "/count"
        catalog.count_file()  # Exercise a preloaded parent as well.

        def slow_read(*args):
            entered.set()
            if not release.wait(5):
                raise TimeoutError
            raise catalog.CatalogUnavailable

        def worker():
            with patch.object(catalog, "read_catalog", slow_read), self.assertRaises(catalog.CatalogUnavailable):
                catalog.read(path, "")

        child = ctx.Process(target=worker)
        child.start()
        try:
            self.assertTrue(entered.wait(5))
            with patch.object(catalog, "read_catalog", side_effect=AssertionError):
                self.assertEqual(catalog.read(path, ""), ("503 Service Unavailable", {"error": "count_busy"}))
        finally:
            release.set()
            child.join(6)
        self.assertEqual(child.exitcode, 0)
        with patch.object(catalog, "read_catalog", return_value=("200 OK", {})):
            self.assertEqual(catalog.read(path, "")[0], "200 OK")

    def test_busy_count_skips_database(self):
        with catalog._count_slot, patch.object(catalog, "parking_grant") as grant:
            self.assertEqual(catalog.read(catalog.PARKING + "/count", "brand=Renault")[0], "503 Service Unavailable")
            grant.assert_not_called()

    def test_count_ceiling(self):
        for total in (0, 10000, 10001):
            with patch.object(catalog, "parking_grant", return_value={}), patch.object(
                    catalog, "query_rows", return_value=[{"total": total}]) as read_rows:
                self.assertEqual(catalog.read(catalog.PARKING + "/count", "")[1],
                                 {"count": min(total, 10000), "capped": total > 10000})
                self.assertEqual(read_rows.call_args.args[1]["page_size"], 10001)
                self.assertEqual(read_rows.call_args.kwargs["timeout_ms"], 300)

    def test_display_window_respects_publication_grant(self):
        grant = {"valid_from": "2020-01-01T00:00:00Z", "valid_until": "2100-01-01T00:00:00Z", "seconds": 86400}
        with patch.object(catalog, "_parking_cache", None), patch.object(catalog.subprocess, "run") as evaluate:
            evaluate.return_value.stdout = json.dumps(grant)
            with patch.object(catalog, "_parking_cache", None), patch.dict(os.environ, clear=True):
                evaluate.return_value.stdout = json.dumps(dict(grant, seconds=30 * 86400))
                self.assertEqual(catalog.parking_grant()["seconds"], 8 * 86400)
            with patch.object(catalog, "_parking_cache", None), patch.dict(os.environ, LEPARKING_DISPLAY_DAYS="40"):
                self.assertEqual(catalog.parking_grant()["seconds"], 8 * 86400)
            evaluate.return_value.stdout = json.dumps(grant)
            with patch.dict(os.environ, LEPARKING_DISPLAY_DAYS="40"):
                self.assertEqual(catalog.parking_grant()["seconds"], 86400)
            with patch.object(catalog, "_parking_cache", None), patch.dict(os.environ, LEPARKING_DISPLAY_DAYS="0"):
                with self.assertRaises(catalog.CatalogUnavailable):
                    catalog.parking_grant()

    @patch.dict(os.environ, {"AUTOFIND_PRIVATE_CATALOG": "1"})
    def test_real_node_policy_and_cache_deadline(self):
        import shutil
        node = shutil.which("node")
        if node is None:
            self.skipTest("Real grant check requires Node.js >= 22.18 (node absent)")
        version = subprocess.check_output([node, "--version"], text=True).strip()
        if tuple(map(int, version.lstrip("v").split(".")[:2])) < (22, 18):
            self.skipTest(f"Real grant check requires Node.js >= 22.18 (found {version})")
        package = catalog.GRANT_CHECK.parents[1]
        if not (package / "dist/index.js").is_file():
            self.skipTest("Real grant check requires built source-registry/dist/index.js")
        with tempfile.TemporaryDirectory() as temp, patch.object(catalog, "_parking_cache", None):
            root = Path(temp)
            (root / "bin").mkdir()
            (root / "dist").symlink_to(package / "dist")
            (root / "data/private-catalog").mkdir(parents=True)
            filename = "data/private-catalog/src_leparking_fr.json"
            document = (package / filename).read_text()
            script = package / "bin/leparking-catalog-grant.mjs"
            shutil.copy(script, root / "bin")
            # Execute the real evaluator at a fixed instant independent of the test clock.
            preload = root / "clock.mjs"
            preload.write_text("const D=Date;globalThis.Date=class extends D {constructor(...a){super(...(a.length?a:['2026-12-03T12:00Z']))}}")
            with patch.object(catalog, "GRANT_CHECK", root / "bin/check"), patch.dict(os.environ, NODE_OPTIONS=f"--import={preload}"), patch.object(catalog, "datetime", wraps=datetime) as clock:
                clock.now.return_value = datetime(2026, 12, 3, 12, tzinfo=timezone.utc)
                (root / filename).write_text(document)
                grant = catalog.parking_grant()
                self.assertEqual(grant["seconds"], 8 * 86400)
                (root / filename).write_text("{}")
                self.assertIs(grant, catalog.parking_grant())
                clock.now.return_value = datetime.fromisoformat(grant["valid_until"])
                self.assertEqual(call(catalog.PARKING)[0], "503 Service Unavailable")
                for invalid in [document.replace("2027-12-03", "2026-12-03"), json.dumps({})]:
                    (root / filename).write_text(invalid)
                    self.assertEqual(call(catalog.PARKING)[0], "503 Service Unavailable")

    @patch.dict(os.environ, LEBONCOIN_CATALOGUE_ENABLED="1")
    def test_source_boundaries(self):
        for path, query, expected in [(catalog.PARKING, "after=1", "400"), (catalog.LIST, "after=lp-AAAAAAAA", "400"),
                                      (catalog.PARKING + "/lp-aaaaaaaa", "", "404"), (catalog.PARKING, "limit=101", "400")]:
            self.assertTrue(catalog.read(path, query)[0].startswith(expected))
