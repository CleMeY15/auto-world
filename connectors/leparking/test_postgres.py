"""Uses only the private Unix socket created by test-postgres.sh."""

import json
import os
import re
import sys
import unittest
from contextlib import closing, contextmanager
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
    @contextmanager
    def private_service(self):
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
                f"[pilot]\nhost={socket}\ndbname=aw0211_disposable\nuser=aw_leparking_writer\n"
            )
            with admin, admin.cursor() as cur:
                setup = Path("README.md").read_text().split("## Première exécution")[0]
                for kind, block in re.findall(
                    r"```(sh|sql)\n(.*?)```", setup, re.DOTALL
                ):
                    if kind == "sql":
                        cur.execute("CREATE ROLE aw_leparking_writer LOGIN")
                        cur.execute("CREATE ROLE aw_leparking_reader LOGIN")
                        cur.execute(block)
                    else:
                        migration = block.strip().split("-f ")[1]
                        cur.execute(Path(migration).read_text())

            def invoke(args, code=0):
                with (
                    patch.object(sys, "argv", ["cli.py", "--service", "pilot", *args]),
                    patch.object(sys, "stdout", new_callable=StringIO) as out,
                ):
                    self.assertEqual(cli.main(), code)
                    return json.loads(out.getvalue())

            with (
                patch.dict(os.environ, {"PGSERVICEFILE": str(service)}),
                patch.object(cli, "fetch") as fetch,
                patch.object(cli.time, "sleep"),
            ):
                try:
                    yield admin, root, invoke, fetch
                finally:
                    with admin, admin.cursor() as cur:
                        cur.execute(Path("migrations/003.down.sql").read_text())
                        cur.execute(Path("migrations/002.down.sql").read_text())
                        cur.execute(Path("migrations/001.down.sql").read_text())
                        cur.execute(
                            "DROP ROLE aw_leparking_writer, aw_leparking_reader"
                        )

    def test_fresh_setup_reader(self):
        with self.private_service():
            socket = os.environ["AW0211_TEST_SOCKET"]
            with closing(
                psycopg2.connect(
                    host=socket, user="aw_leparking_reader", dbname="aw0211_disposable"
                )
            ) as reader:
                with reader, reader.cursor() as cur:
                    cur.execute("SELECT * FROM aw_leparking.catalogue")
                for table in (
                    "page",
                    "observation",
                    "run",
                    "monthly_quota",
                    "listing",
                    "segment",
                ):
                    with (
                        self.assertRaises(psycopg2.errors.InsufficientPrivilege),
                        reader,
                        reader.cursor() as cur,
                    ):
                        cur.execute("SELECT * FROM aw_leparking." + table)

    def test_cli_with_writer_and_private_service(self):
        with self.private_service() as (admin, root, invoke, fetch):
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
            invoke(["import-archive", "--archive", location, "--run", result["run"]])
            self.assertEqual(invoke(["status"])["latest"][1], "archive_imported")
            fetch.assert_called_once()
            self.assertEqual(invoke(["status"])["used"], 1)

    def test_expired_reenrich(self):
        with self.private_service() as (admin, root, invoke, fetch):
            location = str(root / "archive")
            fetch.return_value = SimpleNamespace(status=200, body=page(card()))
            invoke(["collect", "--archive", location, "--url", URL])
            expired = next(Path(location).glob("*.gz"))
            expired.unlink()
            fetch.return_value = SimpleNamespace(
                status=200, body=page(card("DEMO0002"))
            )
            recent = str(root / "recent")
            invoke(["collect", "--archive", recent, "--url", URL])
            with admin, admin.cursor() as cur:
                cur.execute(
                    "UPDATE aw_leparking.observation SET brand='old',original_url=NULL"
                )
                cur.execute(
                    "SELECT source_listing_id,first_seen,last_seen FROM aw_leparking.listing ORDER BY 1"
                )
                dates = cur.fetchall()
            for updated in (1, 0):
                self.assertEqual(
                    invoke(["reenrich", "--archive", location, "--archive", recent]),
                    {"updated": updated, "missing_bodies": 1},
                )
            with admin, admin.cursor() as cur:
                cur.execute(
                    "SELECT source_listing_id,first_seen,last_seen FROM aw_leparking.listing ORDER BY 1"
                )
                self.assertEqual(cur.fetchall(), dates)
                cur.execute(
                    "SELECT brand,original_url IS NULL FROM aw_leparking.observation ORDER BY source_listing_id"
                )
                self.assertEqual(cur.fetchall(), [("old", True), (None, False)])

            blob = next(Path(recent).glob("*.gz"))
            other = archive.capture(
                Path(recent), "fixture", page(card("DEMO9999")), URL, 200, 1
            )
            with admin, admin.cursor() as cur:
                cur.execute(
                    "UPDATE aw_leparking.page SET sha256=%s WHERE sha256=%s",
                    (other["sha256"], blob.stem),
                )
            with self.assertRaisesRegex(ValueError, "archived_observation_missing"):
                invoke(["reenrich", "--archive", recent])
            with admin, admin.cursor() as cur:
                cur.execute(
                    "UPDATE aw_leparking.page SET sha256=%s WHERE sha256=%s",
                    (blob.stem, other["sha256"]),
                )
            blob.write_bytes(b"bad")
            with self.assertRaisesRegex(ValueError, "archive_integrity"):
                invoke(["reenrich", "--archive", recent])

    def test_segmented_failures(self):
        with self.private_service() as (admin, root, invoke, fetch):
            recent = str(root / "archive")
            for command in ("plan", "collect-segments"):
                for status, body, error, outcome, attempts in (
                    (403, b"", None, "blocked", 1),
                    (429, b"", None, "blocked", 1),
                    (200, b"captcha", None, "blocked", 1),
                    (503, page("captcha"), None, "blocked", 1),
                    (503, b"down", None, "server_error", 3),
                    (400, b"", None, "http_error", 1),
                    (200, b"unknown", None, "unrecognized_page", 1),
                    (0, b"", cli.Timeout("timeout"), "network_error", 3),
                    (0, b"", cli.SSLError("tls"), "tls_error", 1),
                ):
                    with self.subTest(command=command, outcome=outcome, status=status):
                        fetch.side_effect = error
                        fetch.return_value = SimpleNamespace(status=status, body=body)
                        result = invoke([command, "--archive", recent], code=2)
                        self.assertEqual(result["status"], outcome)
                        with admin, admin.cursor() as cur:
                            cur.execute(
                                "SELECT r.status,p.http_status,count(*) FROM aw_leparking.run r JOIN aw_leparking.page p ON p.run_id=r.id WHERE r.id=%s GROUP BY 1,2",
                                (result["run"],),
                            )
                            self.assertEqual(
                                cur.fetchall(), [(outcome, status, attempts)]
                            )
            with self.assertRaisesRegex(ValueError, "segmented_run_resume"):
                invoke(["import-archive", "--archive", recent, "--run", result["run"]])
            missing = str(root / "typo")
            with self.assertRaisesRegex(ValueError, "archive_not_found"):
                invoke(["reenrich", "--archive", missing])
            self.assertFalse(Path(missing).exists())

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

    def test_model_plan_resume_and_priority(self):
        import segments
        from test_model_split import facet, result

        ctx = {
            "tab_id": "t0",
            "query": "",
            "critere": [],
            "cur_page": 1,
            "sliders": {"millesime": {"min": "2020", "max": "2020"}},
            "nb_results": 20,
        }
        countries = facet("id_pays", 2, "FRANCE", 10) + facet(
            "id_pays", 1, "ALLEMAGNE", 10
        )
        root = segments.document(
            result(ctx, countries + facet("id_marque", 1, "DEMO", 20))
        )
        calls = []

        def probe(form):
            sent = json.loads(form["ajax"])
            calls.append(sent["critere"])
            if "id_pays" not in sent["critere"]:
                return result(sent, countries)
            sent["nb_results"] = 10
            return result(
                sent,
                facet("id_modele", 12, "SMALL", 2) + facet("id_modele", 13, "BIG", 7),
            )

        with self.private_service() as (db, archive_dir, _, _):
            with db, db.cursor() as cur:
                cur.execute("SET search_path=aw_leparking")
                cur.execute(Path("migrations/003.down.sql").read_text())
                cur.execute("SET ROLE aw_leparking_writer")
                cur.execute(
                    "INSERT INTO segment(month,brand,country,brand_id,country_id,year_min,year_max,expected,capped,cursor_page) SELECT "
                    + storage.MONTH
                    + ",'DEMO','FRANCE','1','2',2020,2020,11,true,3"
                )
                cur.execute(
                    "INSERT INTO segment(month,brand,country,brand_id,country_id,expected,capped) SELECT "
                    + storage.MONTH
                    + ",'OTHER','ALLEMAGNE','0','1',2,false"
                )
                cur.execute("RESET ROLE")
                for _ in range(2):
                    cur.execute(Path("migrations/003.up.sql").read_text())
                cur.execute("SET ROLE aw_leparking_writer")
            segments.plan(db, root, probe, 5, None, ["FRANCE"])

            def interrupt(_):
                raise RuntimeError("interrupted")

            with self.assertRaisesRegex(RuntimeError, "interrupted"):
                segments.plan(
                    db,
                    root,
                    interrupt,
                    5,
                    None,
                )
            segments.plan(db, root, probe, 5, None)
            segments.plan(db, root, lambda _: self.fail("unexpected probe"), 5, None)
            self.assertEqual(
                calls,
                [
                    {"id_marque": ["1"]},
                    {"id_marque": ["1"], "id_pays": ["2"]},
                    {"id_marque": ["1"], "id_pays": ["1"]},
                ],
            )
            with db, db.cursor() as cur:
                cur.execute(
                    "SELECT model_sum,split_expected,cursor_page FROM segment WHERE country_id='2' AND model_id IS NULL"
                )
                self.assertEqual(cur.fetchone(), (9, 10, 3))
                cur.execute(
                    "SELECT count(*) FROM segment WHERE model_id='13' AND capped"
                )
                self.assertEqual(cur.fetchone()[0], 2)
                cur.execute("SELECT sum(probes) FROM country_plan")
                self.assertEqual(cur.fetchone()[0], 2)
            run = str(uuid4())
            storage.start(db, run, archive.now())

            def collect(form, url, budget):
                sent = json.loads(form["ajax"])
                body = result(sent, card())
                calls.append(sent["critere"])
                return body, archive.capture(
                    archive_dir, run, body, url, 200, budget, True
                )

            segments.collect(db, root, collect, run, 1)
            self.assertEqual(
                calls[-1], {"id_marque": ["1"], "id_pays": ["2"], "id_modele": ["12"]}
            )
            segments.collect(db, root, collect, run, 1, ["ALLEMAGNE"])
            self.assertEqual(calls[-1]["id_pays"], ["1"])
            with db, db.cursor() as cur:
                cur.execute("RESET ROLE")
                cur.execute(Path("migrations/003.down.sql").read_text())
                cur.execute("SELECT count(*),max(cursor_page) FROM segment")
                self.assertEqual(cur.fetchone(), (3, 3))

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
                for _ in range(2):
                    cur.execute(Path("migrations/003.up.sql").read_text())
                cur.execute("SET ROLE aw_leparking_writer")
            self.assertEqual(
                storage.reenrich(db, [root], [run]), {"updated": 1, "missing_bodies": 0}
            )
            self.assertEqual(
                storage.reenrich(db, [root], None), {"updated": 0, "missing_bodies": 0}
            )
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

            def undated(form):
                if "id_pays" in json.loads(form["ajax"])["critere"]:
                    self.fail("no year partition for max=0")
                return (
                    probe(form)
                    .replace(b'"max": "2020"', b'"max": "0"')
                    .replace(b'"min": "2000"', b'"min": "0"')
                )

            segments.plan(db, tree, undated, 1, None)
            with db, db.cursor() as cur:
                cur.execute("SELECT year_min,year_max,expected,capped FROM segment")
                self.assertEqual(cur.fetchall(), [(None, None, 2, True)])
            segments.plan(db, tree, probe, 1900, None)
            segments.plan(db, tree, lambda _: self.fail("already planned"), 1900, None)
            for table, columns in (
                ("observation", ["title", "url", "source_listing_id"]),
                ("segment", ["expected", "month"]),
                ("monthly_quota", ["month", "source_listing_id"]),
                ("page", []),
                ("listing", []),
                ("run", []),
            ):
                for sql in [
                    f"DELETE FROM {table} WHERE false",
                    *(f"UPDATE {table} SET {col}={col} WHERE false" for col in columns),
                ]:
                    with (
                        self.subTest(sql=sql),
                        self.assertRaises(psycopg2.errors.InsufficientPrivilege),
                        db,
                        db.cursor() as cur,
                    ):
                        cur.execute(sql)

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
            from test_regressions import nav, selected

            for outcome, page_no, extra, mutate in (
                ("repeated_page", 2, card("DEMO0002") + selected(2), None),
                ("partial_pagination", 1, card() + nav(3), None),
                ("capped", 80, card() + selected(80) + nav(81), None),
                ("pagination_mismatch", 2, card() + selected(2), "cur_page"),
                ("pagination_mismatch", 2, card() + selected(3), None),
                ("filter_mismatch", 1, card(), "critere"),
                ("year_filter_mismatch", 1, card(), "year"),
                ("quota_exceeded", 1, card("DEMO9999"), None),
            ):
                with self.subTest(outcome=outcome, mutate=mutate):
                    with db, db.cursor() as cur:
                        cur.execute(
                            "UPDATE segment SET cursor_page=%s,status='active',year_min=0,year_max=2010,previous_ids=ARRAY['DEMO0002'],page_offset=0",
                            (page_no,),
                        )

                    def reply(url, form=None, mutate=mutate, extra=extra):
                        if form is None:
                            return SimpleNamespace(status=200, body=fixture([]))
                        ctx = json.loads(form["ajax"])
                        self.assertEqual(ctx["sliders"]["millesime"]["cur_min"], "0")
                        if mutate == "cur_page":
                            ctx["cur_page"] = 1
                        if mutate == "critere":
                            ctx["critere"] = {}
                        if mutate == "year":
                            ctx["sliders"]["millesime"]["cur_min"] = "1900"
                        return SimpleNamespace(
                            status=200,
                            body=page(
                                FORM.replace(
                                    '{"tab_id":"t0","query":"critères réels","cur_page":1}',
                                    json.dumps(ctx),
                                )
                                + extra
                            ),
                        )

                    service = root / "pg_service.conf"
                    service.write_text(
                        f"[test]\nhost={os.environ['AW0211_TEST_SOCKET']}\ndbname=aw0211_disposable\nuser=postgres\n"
                    )
                    with (
                        patch.object(cli, "fetch", side_effect=reply),
                        patch.object(cli.time, "sleep"),
                        patch.object(
                            storage,
                            "LIMIT",
                            0 if outcome == "quota_exceeded" else 800000,
                        ),
                        patch.dict(os.environ, {"PGSERVICEFILE": str(service)}),
                        patch.object(
                            sys,
                            "argv",
                            [
                                "cli.py",
                                "--service",
                                "test",
                                "collect-segments",
                                "--archive",
                                str(root / "batch"),
                            ],
                        ),
                        patch.object(sys, "stdout", new_callable=StringIO) as out,
                    ):
                        code = cli.main()
                        result = json.loads(out.getvalue())
                        attempt, actual = result["run"], result["status"]
                    terminal = outcome in (
                        "repeated_page",
                        "partial_pagination",
                        "capped",
                    )
                    self.assertEqual(
                        (code, actual), (0, "complete") if terminal else (2, outcome)
                    )
                    with db, db.cursor() as cur:
                        cur.execute("SELECT status FROM run WHERE id=%s", (attempt,))
                        self.assertEqual(cur.fetchone()[0], actual)
                        cur.execute("SELECT status,cursor_page FROM segment")
                        self.assertEqual(
                            cur.fetchall(),
                            [(outcome if terminal else "active", page_no)],
                        )
                        cur.execute(
                            "SELECT count(*) FROM page WHERE run_id=%s AND method='POST'",
                            (attempt,),
                        )
                        self.assertEqual(cur.fetchone()[0], 1)
            with db, db.cursor() as cur:
                for _ in range(2):
                    cur.execute(Path("migrations/003.down.sql").read_text())
                cur.execute(Path("migrations/002.down.sql").read_text())
                cur.execute("SELECT count(*) FROM catalogue")
                self.assertEqual(cur.fetchone()[0], 3)
                cur.execute(Path("migrations/001.down.sql").read_text())
                cur.execute("DROP ROLE aw_leparking_writer")
