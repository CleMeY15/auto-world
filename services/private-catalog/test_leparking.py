"""Both readers exercised on a local disposable PostgreSQL socket."""
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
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
                    "psql", "-Xq", "-h", "/socket", "-U", "postgres", "-d", "autoworld"],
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
                self.assertEqual(first["modelsByBrand"], {"Citroën": ["C3"], "Donkervoort": ["C3"]})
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
                cur.execute("REVOKE SELECT ON aw_leparking.catalog_current FROM af_rust_export_reader")
                with self.assertRaises(catalog.CatalogUnavailable):
                    page("")


class GrantTests(TestCase):
    @patch.dict(os.environ, {"AUTOFIND_PRIVATE_CATALOG": "1"})
    def test_real_node_policy_and_cache_deadline(self):
        import json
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
                self.assertEqual(grant["seconds"], 2592000)
                (root / filename).write_text("{}")
                self.assertIs(grant, catalog.parking_grant())
                clock.now.return_value = datetime.fromisoformat(grant["valid_until"])
                self.assertEqual(call(catalog.PARKING)[0], "503 Service Unavailable")
                for invalid in [document.replace("2027-12-03", "2026-12-03"), json.dumps({})]:
                    (root / filename).write_text(invalid)
                    self.assertEqual(call(catalog.PARKING)[0], "503 Service Unavailable")

    def test_source_boundaries(self):
        for path, query, expected in [(catalog.PARKING, "after=1", "400"), (catalog.LIST, "after=lp-AAAAAAAA", "400"),
                                      (catalog.PARKING + "/lp-aaaaaaaa", "", "404"), (catalog.PARKING, "limit=101", "400")]:
            self.assertTrue(catalog.read(path, query)[0].startswith(expected))


class ParkingReaderUnitTests(TestCase):
    def setUp(self):
        grant = {"valid_from": "2020-01-01T00:00:00+00:00", "valid_until": "2099-01-01T00:00:00+00:00", "seconds": 86400}
        self.addCleanup(setattr, catalog, "_parking_cache", catalog._parking_cache)
        catalog._parking_cache = None
        check = patch.object(catalog.subprocess, "run")
        self.addCleanup(check.stop)
        import json
        check.start().return_value.stdout = json.dumps(grant)

    @patch.object(catalog, "query_rows")
    def test_detail(self, query):
        query.return_value = [{"id": "ABCDEFGH", "last_seen": datetime.now(timezone.utc), "first_seen": None,
                               "price_eur": None, "has_photos": False}]
        status, detail = catalog.read(catalog.PARKING + "/lp-ABCDEFGH", "")
        self.assertEqual((status, detail["source_listing_id"]), ("200 OK", "lp-ABCDEFGH"))

    @patch.object(catalog, "query_rows", return_value=[])
    def test_list(self, query):
        status, page = catalog.read("/internal/leparking", "")
        self.assertEqual((status, page["dataset"]), ("200 OK", "autoworld/leparking"))
        self.assertEqual(query.call_count, 2)

    @patch.object(catalog, "query_rows")
    def test_choices(self, query):
        query.return_value = [{"facet": "brand", "brand": "", "value": "citroen", "display": "CITROEN"}]
        self.assertEqual(catalog.parking_choices(catalog.parking_grant())[0], ["Citroën"])
