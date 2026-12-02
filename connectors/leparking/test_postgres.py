"""Uses only the private Unix socket created by test-postgres.sh."""

import json
import os
import sys
import unittest
from contextlib import closing
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import psycopg2

import archive
import cli
import storage
from test_connector import URL, card, page


@unittest.skipUnless(os.environ.get("AW0211_TEST_SOCKET"), "run test-postgres.sh")
class Database(unittest.TestCase):
    def test_cli_with_writer_and_private_service(self):
        socket = os.environ["AW0211_TEST_SOCKET"]
        with (
            closing(
                psycopg2.connect(
                    host=socket, user="postgres", dbname="aw0211_disposable"
                )
            ) as admin,
            TemporaryDirectory() as d,
        ):
            root = Path(d)
            service = root / "pg_service.conf"
            service.write_text(
                f"[pilot]\nhost={socket}\ndbname=aw0211_disposable\nuser=pilot\n"
            )
            with admin, admin.cursor() as cur:
                cur.execute(Path("migrations/001.up.sql").read_text())
                cur.execute(Path("migrations/002.up.sql").read_text())
                cur.execute("CREATE ROLE pilot LOGIN")
                cur.execute("GRANT USAGE ON SCHEMA aw_leparking TO pilot")
                cur.execute(
                    "GRANT SELECT, INSERT ON ALL TABLES IN SCHEMA aw_leparking TO pilot"
                )
                cur.execute("GRANT UPDATE(status) ON aw_leparking.run TO pilot")
                cur.execute(
                    "GRANT UPDATE(first_seen,last_seen,page_id) ON aw_leparking.listing TO pilot"
                )

            with admin, admin.cursor() as cur:
                cur.execute("CREATE ROLE reader LOGIN")
                cur.execute("GRANT USAGE ON SCHEMA aw_leparking TO reader")
                cur.execute("GRANT SELECT ON aw_leparking.catalogue TO reader")
            with closing(
                psycopg2.connect(host=socket, user="reader", dbname="aw0211_disposable")
            ) as reader:
                with reader, reader.cursor() as cur:
                    cur.execute("SELECT * FROM aw_leparking.catalogue")
                for table in ("page", "observation", "run", "monthly_quota"):
                    with (
                        self.assertRaises(psycopg2.errors.InsufficientPrivilege),
                        reader,
                        reader.cursor() as cur,
                    ):
                        cur.execute("SELECT * FROM aw_leparking." + table)

            def invoke(args):
                with (
                    patch.object(sys, "argv", ["cli.py", "--service", "pilot", *args]),
                    patch.object(sys, "stdout", new_callable=StringIO) as out,
                ):
                    self.assertEqual(cli.main(), 0)
                    return json.loads(out.getvalue())

            with (
                patch.dict(os.environ, {"PGSERVICEFILE": str(service)}),
                patch.object(cli, "fetch") as fetch,
                patch.object(cli.time, "sleep"),
            ):
                fetch.return_value = SimpleNamespace(status=200, body=page(card()))
                location = str(root / "archive")
                result = invoke(["collect", "--archive", location, "--url", URL])
                self.assertEqual(result["status"], "complete")
                for entry in Path(location).iterdir():
                    os.utime(entry, (0, 0))
                with admin, admin.cursor() as cur:
                    cur.execute("SELECT pg_advisory_lock(211,0)")
                with self.assertRaisesRegex(ValueError, "collector_busy"):
                    invoke(["collect", "--archive", location, "--url", URL])
                with admin, admin.cursor() as cur:
                    cur.execute("SELECT pg_advisory_unlock(211,0)")
                self.assertEqual(
                    invoke(
                        [
                            "import-archive",
                            "--archive",
                            location,
                            "--run",
                            result["run"],
                        ]
                    )["status"],
                    "archive_imported",
                )
                self.assertEqual(invoke(["status"])["latest"][1], "complete")
                with admin, admin.cursor() as cur:
                    cur.execute(
                        "UPDATE aw_leparking.run SET status='interrupted' WHERE id=%s",
                        (result["run"],),
                    )
                invoke(
                    ["import-archive", "--archive", location, "--run", result["run"]]
                )
                self.assertEqual(invoke(["status"])["latest"][1], "archive_imported")
                fetch.assert_called_once()
                self.assertEqual(invoke(["status"])["used"], 1)
            with admin, admin.cursor() as cur:
                cur.execute(Path("migrations/002.down.sql").read_text())
                cur.execute(Path("migrations/001.down.sql").read_text())
                cur.execute("DROP ROLE pilot, reader")

    def test_migrations_replay_quota(self):
        with (
            closing(
                psycopg2.connect(
                    host=os.environ["AW0211_TEST_SOCKET"],
                    user="postgres",
                    dbname="aw0211_disposable",
                )
            ) as db,
            TemporaryDirectory() as d,
        ):
            root = Path(d)
            with db.cursor() as cur:
                cur.execute(Path("migrations/001.up.sql").read_text())
                cur.execute(Path("migrations/002.up.sql").read_text())
                cur.execute("SET search_path=aw_leparking")
            run = str(uuid4())
            body = page(card(price=""))
            record = archive.capture(root, run, body, URL, 200, 5000)
            for _ in range(2):
                self.assertEqual(cli.replay(db, root, run, 5000), "archive_imported")
                with db.cursor() as cur:
                    for table in (
                        "run",
                        "page",
                        "listing",
                        "observation",
                        "monthly_quota",
                    ):
                        cur.execute("SELECT count(*) FROM " + table)
                        self.assertEqual(cur.fetchone()[0], 1)
                    cur.execute("SELECT price_eur FROM catalogue")
                    self.assertIsNone(cur.fetchone()[0])
            with db, db.cursor() as cur:
                cur.execute(
                    "INSERT INTO monthly_quota SELECT "
                    + storage.MONTH
                    + ",lpad(n::text,8,'0') FROM generate_series(1,799999) n"
                )
            updated = page(card(price="5 000 €"))
            update = archive.capture(root, run, updated, URL, 200, 5000)
            self.assertEqual(cli.process(db, update, updated)[0], "ok")
            extra = page(card("DEMO0002") + card(price="9 000 €"))
            denied = archive.capture(root, run, extra, URL, 200, 5000)
            self.assertEqual(cli.process(db, denied, extra)[0], "quota_exceeded")
            self.assertEqual(storage.status(db)["used"], 800000)
            with db.cursor() as cur:
                cur.execute("SELECT price_eur FROM catalogue")
                self.assertEqual(cur.fetchall(), [(5000,)])
                cur.execute("SELECT count(*) FROM observation")
                self.assertEqual(cur.fetchone()[0], 2)
                cur.execute("SELECT sha256 FROM page WHERE id=%s", (record["id"],))
                self.assertEqual(cur.fetchone()[0], record["sha256"])
            with patch.object(archive, "now", return_value="2000-01-01T00:00:00+00:00"):
                older = archive.capture(root, str(uuid4()), body, URL, 200, 1)
            self.assertEqual(cli.replay(db, root, older["run_id"], 1), "limit_reached")
            with db, db.cursor() as cur:
                cur.execute(
                    "SELECT first_seen=%s, last_seen=%s, page_id=%s, price_eur FROM catalogue",
                    (older["observed_at"], update["observed_at"], update["id"]),
                )
                self.assertEqual(cur.fetchall(), [(True, True, True, 5000)])
                cur.execute(Path("migrations/002.down.sql").read_text())
                cur.execute(Path("migrations/001.down.sql").read_text())
                cur.execute("SELECT to_regnamespace('aw_leparking')")
                self.assertIsNone(cur.fetchone()[0])

    def test_existing_001_and_monthly_resume(self):
        import segments
        from test_connector import FORM
        from test_full_listing import vehicle_card

        with (
            closing(
                psycopg2.connect(
                    host=os.environ["AW0211_TEST_SOCKET"],
                    user="postgres",
                    dbname="aw0211_disposable",
                )
            ) as db,
            TemporaryDirectory() as d,
        ):
            root = Path(d)
            run = str(uuid4())
            body = vehicle_card('{"@type":"Vehicle","color":"BLEU"}')
            receipt = archive.capture(root, run, body, URL, 200, 20)
            with db, db.cursor() as cur:
                cur.execute(Path("migrations/001.up.sql").read_text())
                cur.execute("SET search_path=aw_leparking")
                cur.execute("INSERT INTO run VALUES(%s,now(),'complete')", (run,))
                cur.execute(
                    """INSERT INTO page VALUES (%(id)s,%(run_id)s,%(sha256)s,%(url)s,%(request_url)s,%(method)s,200,now(),0)""",
                    receipt,
                )
                cur.execute(
                    "INSERT INTO observation(page_id,source_id,source_listing_id,url,title) VALUES(%s,%s,'DEMO0001',%s,'Demo')",
                    (receipt["id"], storage.SOURCE, URL),
                )
                cur.execute(
                    "INSERT INTO listing VALUES(%s,'DEMO0001',%s,now(),now())",
                    (storage.SOURCE, receipt["id"]),
                )
                cur.execute("INSERT INTO monthly_quota VALUES(current_date,'DEMO0001')")
                cur.execute("CREATE ROLE aw_leparking_writer")
                cur.execute("GRANT USAGE ON SCHEMA aw_leparking TO aw_leparking_writer")
                cur.execute(
                    "GRANT SELECT,INSERT ON run,page,observation,listing,monthly_quota TO aw_leparking_writer"
                )
                cur.execute(
                    "GRANT UPDATE(first_seen,last_seen,page_id) ON listing TO aw_leparking_writer"
                )
                for _ in range(2):
                    cur.execute(Path("migrations/002.up.sql").read_text())
                cur.execute("SET ROLE aw_leparking_writer")
            self.assertEqual(storage.reenrich(db, root, [run]), 1)
            self.assertEqual(storage.reenrich(db, root, None), 0)
            with db, db.cursor() as cur:
                cur.execute("RESET ROLE")
            with db, db.cursor() as cur:
                cur.execute(
                    "SELECT color,country_code,(SELECT count(*) FROM monthly_quota) FROM catalogue"
                )
                self.assertEqual(cur.fetchall(), [("BLEU", "DE", 1)])

            def fixture(crit, extra=""):
                ctx = {
                    "tab_id": "t0",
                    "cur_page": 1,
                    "query": "",
                    "critere": crit,
                    "sliders": {"millesime": {"min": "2000", "max": "2020"}},
                    "nb_results": "2",
                }
                return page(
                    FORM.replace(
                        '{"tab_id":"t0","query":"critères réels","cur_page":1}',
                        json.dumps(ctx),
                    )
                    + extra
                )

            def facet(key, num, label):
                return f"""<li onclick="javascript:ctrl.set_criteria('{key}',{num},'{label}',this)">{label} (2)</li>"""

            tree = segments.document(fixture([], facet("id_marque", 1, "Demo")))

            def probe(form):
                return fixture(
                    json.loads(form["ajax"])["critere"], facet("id_pays", 2, "Pays")
                )

            with db, db.cursor() as cur:
                cur.execute("SET ROLE aw_leparking_writer")
            segments.plan(db, tree, probe, 1900, None)

            def request(form, url, budget):
                b = fixture(
                    json.loads(form["ajax"])["critere"],
                    card("DEMO0002") + card("DEMO0003"),
                )
                return b, archive.capture(root, run, b, url, 200, budget, True)

            self.assertEqual(
                segments.collect(db, tree, request, run, 1), "limit_reached"
            )
            self.assertEqual(segments.collect(db, tree, request, run, 10), "complete")
            with db, db.cursor() as cur:
                cur.execute("RESET ROLE")
                cur.execute("SELECT status,cardinality(previous_ids) FROM segment")
                self.assertEqual(cur.fetchall(), [("complete", 2)])
                cur.execute("SELECT count(*) FROM observation")
                self.assertEqual(cur.fetchone()[0], 3)
                cur.execute(Path("migrations/002.down.sql").read_text())
                cur.execute("SELECT count(*) FROM catalogue")
                self.assertEqual(cur.fetchone()[0], 3)
                cur.execute(Path("migrations/001.down.sql").read_text())
