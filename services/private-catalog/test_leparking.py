"""Both readers exercised on a local disposable PostgreSQL socket."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import os
import sys
import tempfile
from unittest import TestCase
from unittest.mock import patch

import catalog_reader as catalog
from test_catalog_reader import call

sys.path.insert(0, str(catalog.PROJECTION.parent))
import test_native_migration as fixtures


def schema(cur):
    root = catalog.ROOT / "connectors/leparking/migrations"
    for filename in ["001.up.sql", "002.up.sql", "004.up.sql", "004.down.sql", "004.up.sql", "004.up.sql"]:
        path = root / filename
        # The catalogue PR precedes integration of the connector migrations.
        if not path.exists() and filename in ("001.up.sql", "002.up.sql"):
            path = Path(__file__).with_name("fixtures") / "leparking" / filename
        cur.execute(path.read_text())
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
            GRANT SELECT ON aw_leparking.catalogue TO af_rust_export_reader""")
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
                cur.execute("REVOKE SELECT ON aw_leparking.catalogue FROM af_rust_export_reader")
                with self.assertRaises(catalog.CatalogUnavailable):
                    page("")


class GrantTests(TestCase):
    @patch.dict(os.environ, {"AUTOFIND_PRIVATE_CATALOG": "1"})
    def test_real_node_policy_and_cache_deadline(self):
        import json
        import shutil
        package = catalog.GRANT_CHECK.parents[1]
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
