"""Both readers exercised on a local disposable PostgreSQL socket."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import os
import sys
import tempfile
from unittest.mock import patch

import catalog_reader as catalog

sys.path.insert(0, str(catalog.PROJECTION.parent))
import test_native_migration as fixtures


class ParkingTests(fixtures.NativeMigrationTests):
    def check_contract(self, cur):
        cur.execute("""CREATE ROLE af_rust_export_reader LOGIN;
            CREATE SCHEMA aw_leparking;
            CREATE VIEW aw_leparking.catalogue AS
            SELECT id AS source_listing_id, 'src_leparking_fr'::text AS source_id,
              'https://www.leparking.fr/tools/' || id || '/0/L/P.html' AS original_url,
              'Électrique' AS title, 'Renault' AS brand, 'Zoé' AS model, null::text AS version,
              2023 AS year, 45000 AS mileage_km, price AS price_eur, 34000 AS old_price_eur,
              'Électrique' AS fuel, 'Automatique' AS gearbox, 'Bleu' AS color, 'Berline' AS category,
              null::text AS engine, 'France' AS country_name, 'FR' AS country, '' AS region,
              '75001' AS postal_code, current_date AS published_on, 'Garage test' AS seller_site,
              'https://www.leparking.fr/fiche' AS detail_url, false AS sponsored, now() AS last_seen, now() AS first_seen, null::text AS seller_type,
              ARRAY['https://cloud.leparking.fr/test.jpg', 'https://other.invalid/img'] AS photos
            FROM (VALUES ('AAAAAAAA',20000), ('BBBBBBBB',20000), ('CCCCCCCC',null::int)) v(id,price);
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
                query = "sort=price-desc&limit=1&q=electrique&yearMin=2020&kmMax=50000&hasPhotos=1"
                first = page(query)
                row = first["items"][0]
                self.assertEqual(row["images"], ["https://cloud.leparking.fr/test.jpg"])
                self.assertEqual(row["source_listing_id"], "lp-AAAAAAAA")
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
