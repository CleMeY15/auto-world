"""Historical price access on the original project DDL and a disposable Unix socket."""
from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch

import test_native_migration as fixture

sys.path.insert(0, str(fixture.HERE.parents[2] / "services/private-catalog"))
import catalog_reader as reader


class HistoryTests(fixture.NativeMigrationTests):
    def check_contract(self, cur):
        ddl = fixture.historical_ddl()
        cur.execute("BEGIN;" + ddl + "COMMIT;")
        cur.execute("INSERT INTO aw_acquisition_trial.metadata VALUES ('schema', %s)",
                    ("leboncoin-private-trial/v1:" + hashlib.sha256(ddl.encode()).hexdigest(),))
        migrations = fixture.HERE / "migrations"
        for name in sorted(migrations.glob("000[2-4]*.up.sql")):
            cur.execute(name.read_text())
        with self.assertRaisesRegex(fixture.psycopg2.Error, "structured_price_guard_required"):
            cur.execute(next(migrations.glob("0006*.up.sql")).read_text())
        cur.execute("ROLLBACK")
        cur.execute(next(migrations.glob("0005*.up.sql")).read_text())
        # Restore/install workflows create roles after running the schema migrations.
        cur.execute(next(migrations.glob("0006*.up.sql")).read_text())
        cur.execute(next(migrations.glob("0006*.down.sql")).read_text())
        cur.execute("""CREATE ROLE af_rust_export_reader LOGIN;
            GRANT USAGE ON SCHEMA aw_acquisition_trial TO af_rust_export_reader;
            GRANT SELECT ON aw_acquisition_trial.catalog_dom_provenance, aw_acquisition_trial.catalog_rust_provenance,
              aw_acquisition_trial.catalog_media_history TO af_rust_export_reader""")
        now = datetime.now(timezone.utc)
        hour = timedelta(hours=1)
        batches = []
        exports = []
        schema = fixture.SCHEMA
        url = "https://www.leboncoin.fr/ad/voitures/42"

        def dom(amount, at, currency="EUR", status="listing", duplicate=None):
            batch = f"{len(batches)+1:032x}"
            batches.append(batch)
            raw = batch.encode()
            proof = duplicate or hashlib.sha256(raw).hexdigest()
            if not duplicate:
                normal = {"schema_version": "leboncoin-replay/v1", "status": status, "source": {
                    "name": "leboncoin", "listing_id": "42", "original_url": url},
                    "fields": {"price": {"status": "observed", "value": {"amountMinor": amount, "currency": currency}}}}
                cur.execute(f"INSERT INTO {schema}.raw_observations VALUES (%s,'leboncoin','42',%s,%s,%s,%s)",
                            (proof, url, at, raw, len(raw)))
                cur.execute(f"INSERT INTO {schema}.observations VALUES (%s,%s)", (proof, json.dumps(normal)))
            cur.execute(f"INSERT INTO {schema}.batches VALUES (%s,'','','','',%s,'{{}}')", (batch, at))
            cur.execute(f"INSERT INTO {schema}.batch_entries VALUES (%s,'42',%s,%s)", (batch, proof, proof))
            return proof

        def rust(at, until, price, key="42", structured=True):
            native = {"source_listing_id": key, "prix": "123 €", "n": len(exports)}
            if price is not None and structured:
                native.update(prix=str(price // 100), sale_price_evidence={"schema": "searchData.ads.offer.price/v1",
                              "list_id": key, "currency": "EUR", "amount_minor": price})
            raw = json.dumps([native]).encode()
            proof = hashlib.sha256(raw).hexdigest()
            values = [{"source_listing_id": key, "price_amount_minor": price, "images": None}]
            cur.execute(f"INSERT INTO {fixture.TABLE}(export_sha256,raw_bytes,exported_at,retain_until,row_count,listings) "
                        "VALUES (%s,%s,%s,%s,1,%s)", (proof, raw, at, until, json.dumps(values)))
            exports.append(proof)
            return proof

        capture = now - 2*hour
        dom(1, capture, duplicate=dom(1, capture))
        dom(0, capture)
        dom("100", capture)
        dom(1, capture, currency="USD")
        dom(None, capture)
        dom(9007199254740992, capture)
        dom(701, now-30*hour)
        dom(701, now-hour)
        rust(now-hour/2, now+hour, 99900)
        rust(now-hour/3, now+hour, None)
        rust(now+hour, now+2*hour, 33300, "43")
        rust(now-hour/4, now+hour, 22200, "43")
        grant = {"valid_from": now-48*hour, "valid_until": now+hour, "normalized_seconds": 86400,
                 "media_seconds": 86400, "dom_batch_ids": batches, "export_ids": exports}
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "service.conf"
            path.write_text("[af_rust_export_reader]\nuser=af_rust_export_reader\ndbname=autoworld\nhost="
                            + cur.connection.info.host + "\n")
            with patch.dict(os.environ, {"PGSERVICEFILE": str(path), "AUTOFIND_OFFER_PRICE_HISTORY":"1"}), \
                 patch.object(reader, "control_version", return_value=(1,)), \
                 patch.object(reader, "publication_grant", return_value=grant):
                def detail():
                    return reader.read(reader.LIST + "/42", "")[1]
                def history():
                    return reader.read(reader.LIST + "/42/price-history", "")
                self.assertNotIn("offer_price_history", detail())
                cur.execute(next(migrations.glob("0006*.up.sql")).read_text())
                self.assertNotIn("offer_price_history", detail())
                cur.execute("""GRANT SELECT ON aw_acquisition_trial.catalog_dom_price_history,
                               aw_acquisition_trial.catalog_rust_price_history TO af_rust_export_reader""")
                self.assertTrue(detail()["offer_price_history"])
                # Runtime disable/downgrade must remove both capability and history.
                cur.execute(f"ALTER TABLE {fixture.TABLE} DISABLE TRIGGER guard_rust_vehicle_evidence")
                self.assertNotIn("offer_price_history", detail())
                self.assertEqual(history()[0], "404 Not Found")
                unverified = rust(now-hour/5, now+hour, 55500, key="44", structured=False)
                cur.execute(f"ALTER TABLE {fixture.TABLE} ENABLE TRIGGER guard_rust_vehicle_evidence")
                # ENABLE is not a revalidation: the view must still refuse unproven cents.
                self.assertTrue(detail()["offer_price_history"])
                self.assertIsNone(reader.read(reader.LIST + "/44/price-history", "")[1]["records"][0]["cents"])
                cur.execute(f"DELETE FROM {fixture.TABLE} WHERE export_sha256=%s", (unverified,))
                exports.remove(unverified)
                cur.execute(next(migrations.glob("0005*.down.sql")).read_text())
                self.assertNotIn("offer_price_history", detail())
                self.assertEqual(history()[0], "404 Not Found")
                cur.execute(next(migrations.glob("0005*.up.sql")).read_text())
                self.assertTrue(detail()["offer_price_history"])
                self.assertEqual(detail()["price_amount_minor"], 701)
                status, result = history()
                self.assertEqual(status, "200 OK")
                rows = result["records"]
                self.assertEqual([r["cents"] for r in rows[:3]], [None,99900,701])
                self.assertCountEqual([r["cents"] for r in rows[3:]], [0,1,None,None,None,None])
                self.assertEqual({r["dateKind"] for r in rows[:2]}, {"file_export"})
                self.assertEqual(set(rows[0]), {"dateKind", "at", "cents"})
                self.assertFalse(result["truncated"])
                with patch.object(reader, "publication_grant", side_effect=[grant, {**grant, "export_ids": []}]):
                    with self.assertRaises(reader.CatalogUnavailable):
                        history()
                with patch.object(reader, "control_version", side_effect=[(1,), (2,)]):
                    with self.assertRaises(reader.CatalogUnavailable):
                        history()
                with patch.dict(grant, {"dom_batch_ids": batches[:-1]}):
                    self.assertEqual(history()[0], "404 Not Found")
                with patch.dict(grant, {"valid_until": now-hour}):
                    self.assertEqual(history()[0], "404 Not Found")
                with patch.dict(grant, {"valid_from": now-hour}):
                    self.assertEqual(len(history()[1]["records"]), 3)
                with patch.dict(grant, {"export_ids": []}):
                    self.assertTrue(all(r["dateKind"] == "source_capture" for r in history()[1]["records"]))
                with patch.dict(os.environ, {"AUTOFIND_OFFER_PRICE_HISTORY":"0"}):
                    self.assertNotIn("offer_price_history", detail())
                    self.assertEqual(history()[0], "404 Not Found")
                cur.execute(f"REVOKE SELECT ON {schema}.catalog_rust_price_history FROM af_rust_export_reader")
                self.assertNotIn("offer_price_history", detail())
                cur.execute(f"GRANT SELECT ON {schema}.catalog_rust_price_history TO af_rust_export_reader")
                self.assertEqual(reader.read(reader.LIST + "/43/price-history", "")[1]["records"][0]["cents"], 22200)
                self.assertEqual(len(reader.read(reader.LIST + "/43/price-history", "")[1]["records"]), 1)
                cur.execute(f"UPDATE {fixture.TABLE} SET suppressed_galleries = ARRAY['42'] WHERE export_sha256=%s",
                            (exports[0],))
                self.assertEqual(history()[1], result)
                for table in ("raw_observations","observations","batch_entries","rust_exports"):
                    cur.execute("SELECT has_table_privilege('af_rust_export_reader',%s,'SELECT')", (schema+"."+table,))
                    self.assertFalse(cur.fetchone()[0])
                # Expired superseding archive suppresses older versions when purged.
                rust(now-hour/5, now-hour/6, 44400)
                cur.execute(f"SELECT {schema}.purge_rust_exports()")
                self.assertEqual(cur.fetchone()[0], 1)
                self.assertTrue(all(r["dateKind"] == "source_capture" for r in history()[1]["records"]))
                for i in range(52):
                    dom(i, now-hour+timedelta(seconds=i+1))
                self.assertTrue(history()[1]["truncated"])
                self.assertEqual([r["cents"] for r in history()[1]["records"]], list(range(51,1,-1)))
                dom(777, now-hour/2, status="unavailable")
                self.assertEqual(history()[0], "404 Not Found")
                cur.execute(next(migrations.glob("0006*.down.sql")).read_text())
                dom(701, now-hour/3, duplicate=None)
                self.assertNotIn("offer_price_history", detail())
