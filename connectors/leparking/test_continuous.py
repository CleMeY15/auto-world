import http.client
import json
import os
import signal
import subprocess
import threading
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager
from datetime import UTC, datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import Mock, patch
from urllib.parse import parse_qs
from uuid import uuid4

import psycopg2

import archive
import check_cycle
import continuous
import segments
import storage
import sweep_plan
from governor import Governor, Halt
from parser import parse
from test_connector import URL, card, page
from test_model_split import facet, result


def ctx(count):
    return {
        "tab_id": "t0",
        "query": "",
        "cur_page": 1,
        "cur_trie": "date",
        "critere": {},
        "sliders": {"millesime": {"min": 2020, "max": 2020}},
        "nb_results": count,
    }


@contextmanager
def local_site():
    site = SimpleNamespace(
        cards=[card()],
        statuses=[],
        agents=[],
        forms=[],
        wrong_total=0,
        paginate=False,
        refuse_second=False,
        huge=False,
        truncate=False,
    )

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            self.reply()

        def do_POST(self):
            form = parse_qs(
                self.rfile.read(int(self.headers["Content-Length"])).decode()
            )
            self.reply(json.loads(form["ajax"][0]))

        def reply(self, form=None):
            site.agents.append(self.headers["User-Agent"])
            count = len(site.cards)
            if self.path == "/index":
                body = b'<a href="modeles/demo.html">Demo</a>'
            elif form is None:
                body = result(ctx(count), facet("id_marque", "1", "Demo", count))
            else:
                site.forms.append(form)
                country = form["critere"].get("id_pays")
                form["nb_results"] = count + (site.wrong_total if country else 0)
                extra = (
                    "".join(site.cards)
                    if country
                    else facet("id_pays", "33", "FRANCE", count)
                )
                if country and site.paginate:
                    number = form["cur_page"]
                    extra = (
                        site.cards[number - 1]
                        + f'<div class="pagin"><b class="pagin_selected">{number}</b></div>'
                    )
                    if number < count:
                        extra += f'<a rel="next" href="?page={number + 1}">suite</a>'
                    if number == 2 and site.refuse_second:
                        site.refuse_second = False
                        site.statuses = [403]
                body = result(form, extra)
            if site.huge:
                body = b" " * (16 * 1024 * 1024 + 1)
            status = site.statuses.pop(0) if site.statuses else 200
            self.send_response(status)
            if site.truncate:
                site.truncate = False
                self.send_header("Content-Length", "100")
                body = b"abc"
            self.end_headers()
            self.wfile.write(body)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever)
    thread.start()

    def fetch(url, form):
        path = "/index" if url == segments.INDEX else "/"
        return continuous.send(f"http://127.0.0.1:{server.server_port}" + path, form)

    try:
        yield site, fetch
    finally:
        server.shutdown()
        thread.join()
        server.server_close()


class GovernorTests(unittest.TestCase):
    def test_spacing_across_workers(self):
        governor = Governor(100)
        governor.rate = 100

        def issue(_):
            governor.acquire()
            return time.monotonic()

        with ThreadPoolExecutor(4) as pool:
            issued = sorted(pool.map(issue, range(8)))
        self.assertGreaterEqual(issued[-1] - issued[0], 0.067)

    def test_ramp_slow_responses_and_global_stop(self):
        now = [0.0]
        governor = Governor(3, lambda: now[0])
        governor.success(0.1)
        now[0] = 61
        governor.success(0.1)
        self.assertEqual(governor.rate, 0.5)
        governor.success(3)
        self.assertEqual(governor.rate, 0.25)
        governor.slowdown("blocked", 30)
        self.assertEqual(governor.next, 91)
        governor.slowdown("blocked")
        self.assertEqual(governor.backoff, 4)
        with self.assertRaises(Halt):
            governor.slowdown("blocked")
        with self.assertRaises(Halt):
            governor.acquire()

    def test_retention_and_partitions(self):
        with TemporaryDirectory() as d:
            root = Path(d)
            now = datetime.now(UTC)
            old = root / (now - timedelta(days=4)).strftime("sweep-%Y%m%d%H")
            new = root / now.strftime("sweep-%Y%m%d%H")
            for path in (old, new):
                path.mkdir()
                archive.capture(path, "demo", b"fixture", "test", 200, 0)
            continuous.purge(root, 3, now)
            self.assertFalse(old.exists())
            self.assertTrue(new.exists())
        c = ctx(5000)
        c["sliders"]["prix"] = {"min": "1", "max": "100"}
        spec = {"brand": "1", "country": "2", "years": [2020, 2020], "model": "3"}
        jobs = sweep_plan.children(segments.document(result(c)), spec, 5000, 2, set())
        self.assertEqual([x["prix"] for x, _, _ in jobs], [[1, 50], [51, 100]])

    def test_empty_page_bounds_compare_by_value_and_type(self):
        sent = ctx(0)
        sent["sliders"] = {
            "prix": {"cur_min": "200001", "cur_max": "400000"},
            "km": {"cur_min": "1", "cur_max": "500"},
            "millesime": {
                "min": 2022,
                "max": 2022,
                "cur_min": "2022",
                "cur_max": "2022",
            },
        }
        form = {"ajax": json.dumps(sent), "tab": "{}"}
        for name in ("prix", "km", "millesime"):
            error = "year_filter_mismatch" if name == "millesime" else "filter_mismatch"
            for edge in ("cur_min", "cur_max"):
                value = int(sent["sliders"][name][edge])
                for echoed, accepted in (
                    (value, True),
                    (str(value), True),
                    (value + 1, False),
                    (float(value), False),
                    (str(float(value)), False),
                    (None, False),
                ):
                    with self.subTest(name=name, edge=edge, echoed=echoed):
                        actual = json.loads(form["ajax"])
                        actual["sliders"][name][edge] = echoed
                        tree = segments.document(result(actual))
                        if accepted:
                            self.assertEqual(sweep_plan.verify(tree, form), 0)
                        else:
                            with self.assertRaisesRegex(ValueError, error):
                                sweep_plan.verify(tree, form)
        # A bound inherited from the seed form must be a string or an
        # integer. Any other type is refused, even when echoed unchanged.
        spec = {"brand": "1", "country": "2", "years": [2020, 2020], "model": "3"}
        for inherited, raw_echo in (
            ("1.0", "1.0"),
            ("1.0", "1.0000000000000001"),
            ("1.0", "true"),
            ("[1.0]", "[true]"),
            ('{"v": 1}', '{"v": true}'),
            ("true", "true"),
        ):
            with self.subTest(inherited=inherited, echoed=raw_echo):
                seed = ctx(0)
                seed["sliders"]["prix"] = {"min": "1", "max": "100", "cur_min": 0}
                html = result(seed)
                self.assertEqual(html.count(b'"cur_min": 0'), 1)
                html = html.replace(
                    b'"cur_min": 0', b'"cur_min": ' + inherited.encode()
                )
                form = sweep_plan.form_for(
                    segments.reload_fields(segments.document(html), 1), spec, 1
                )
                self.assertEqual(
                    json.loads(form["ajax"])["sliders"]["prix"]["cur_min"],
                    json.loads(inherited),
                )
                echo = json.loads(form["ajax"])
                echo["sliders"]["prix"]["cur_min"] = 0
                page_html = result(echo)
                self.assertEqual(page_html.count(b'"cur_min": 0'), 1)
                page_html = page_html.replace(
                    b'"cur_min": 0', b'"cur_min": ' + raw_echo.encode()
                )
                with self.assertRaisesRegex(ValueError, "filter_mismatch"):
                    sweep_plan.verify(segments.document(page_html), form)
        seed = ctx(0)
        seed["sliders"]["prix"] = {"min": "1", "max": "100", "cur_min": "1"}
        form = sweep_plan.form_for(
            segments.reload_fields(segments.document(result(seed)), 1), spec, 1
        )
        echo = json.loads(form["ajax"])
        echo["sliders"]["prix"]["cur_min"] = 1
        self.assertEqual(sweep_plan.verify(segments.document(result(echo)), form), 0)

    def test_page_number_compares_by_value_and_type(self):
        for sent, echoed, accepted in (
            (1, 1, True),
            (1, "1", True),
            (2, "2", True),
            (True, True, False),
            ("1.0", 1.0, False),
            (1, True, False),
            (1, 1.0, False),
            (1, None, False),
            (None, None, False),
        ):
            with self.subTest(sent=sent, echoed=echoed):
                form = ctx(0)
                form["cur_page"] = sent
                actual = dict(form, cur_page=echoed)
                tree = segments.document(result(actual))
                form = {"ajax": json.dumps(form), "tab": "{}"}
                if accepted:
                    self.assertEqual(segments.check_filter(tree, form), 0)
                else:
                    with self.assertRaisesRegex(ValueError, "pagination_mismatch"):
                        segments.check_filter(tree, form)

    def test_price_filter_echo_and_historic_years(self):
        c = ctx(3000)
        c["sliders"]["prix"] = {"min": "1", "max": "100"}
        spec = {
            "brand": "1",
            "country": "33",
            "model": "8",
            "years": [2020, 2020],
            "prix": [1, 50],
        }
        tree = segments.document(result(c))
        form = sweep_plan.form_for(segments.reload_fields(tree, 1), spec, 2)
        actual = json.loads(form["ajax"])
        self.assertEqual(
            sweep_plan.verify(segments.document(result(actual)), form), 3000
        )
        # An empty result page echoes the lower bound as a JSON number.
        actual["sliders"]["prix"]["cur_min"] = 1
        self.assertEqual(
            sweep_plan.verify(segments.document(result(actual)), form), 3000
        )
        for echoed in (2, "1.0", True):
            actual["sliders"]["prix"]["cur_min"] = echoed
            with self.assertRaisesRegex(ValueError, "filter_mismatch"):
                sweep_plan.verify(segments.document(result(actual)), form)
        actual["sliders"]["prix"]["cur_min"] = "1"
        actual["sliders"]["prix"]["cur_max"] = "100"
        with self.assertRaisesRegex(ValueError, "filter_mismatch"):
            sweep_plan.verify(segments.document(result(actual)), form)
        ranges = list(segments.year_windows(2018, 2026, [(2019, 2020), (2023, 2024)]))
        self.assertEqual(
            [x for lo, hi in ranges for x in range(lo, hi + 1)], list(range(2018, 2027))
        )
        self.assertIn((2023, 2024), ranges)

    def test_stop_marker_precedes_connection(self):
        with TemporaryDirectory() as d:
            (Path(d) / "source-stop.json").write_text("{}")
            with (
                patch(
                    "sys.argv", ["continuous.py", "--service", "unused", "--archive", d]
                ),
                patch.object(psycopg2, "connect") as connect,
            ):
                with self.assertRaisesRegex(Halt, "source_stop_latched"):
                    continuous.main()
                connect.assert_not_called()

    def test_refusals_over_http(self):
        with (
            TemporaryDirectory() as d,
            local_site() as (site, fetch),
            patch.object(storage, "save"),
        ):
            governor = Governor(1000)
            governor.rate = 1000
            source = continuous.Source(governor, Path(d), "demo", fetch, lambda _: None)
            site.statuses = [429, 503, 403]
            with self.assertRaisesRegex(Halt, "source_refusal"):
                source.request(None, segments.ROOT)
            self.assertTrue((Path(d) / "source-stop.json").is_file())
            self.assertEqual(governor.errors, 2)
            with self.assertRaises(Halt):
                source.request(None, segments.ROOT)
            self.assertEqual(site.agents, ["AutoWorld/1.0"] * 3)


class RatesAndTransport(unittest.TestCase):
    """Review 1 (Neon) of PR #398: rate ceilings and transport edge cases."""

    def test_rate_bounds_follow_owner_decision(self):
        base = ["--service", "unused", "--archive", "/nonexistent"]
        args = continuous.parse_args(base)
        self.assertEqual((args.rps, args.head_rps), (2.0, 0.2))
        self.assertEqual(continuous.parse_args([*base, "--rps", "2.5"]).rps, 2.5)
        for extra in (
            ["--rps", "2.6"],
            ["--rps", "2.8"],
            ["--rps", "nan"],
            ["--head-rps", "0.6"],
            ["--rps", "0.1", "--head-rps", "0.2"],
        ):
            with (
                self.subTest(extra=extra),
                patch("sys.stderr"),
                self.assertRaises(SystemExit),
            ):
                continuous.parse_args([*base, *extra])
        unit = (
            Path(__file__).parent / "systemd/aw-leparking-continuous.service"
        ).read_text()
        values = dict(
            item.split("=", 1)
            for line in unit.splitlines()
            if line.startswith("Environment=LEPARKING_")
            for item in line.removeprefix("Environment=").split()
        )
        self.assertLessEqual(float(values["LEPARKING_RPS"]), 2.0)
        self.assertIn("--head-rps ${LEPARKING_HEAD_RPS}", unit)

    def test_cap_and_pause_interrupted_by_signal(self):
        governor = Governor(2.0)
        governor.rate = 2.0
        governor.cap(0.2)
        self.assertEqual((governor.maximum, governor.rate), (0.2, 0.2))
        governor.cap(2.0)
        self.assertEqual((governor.maximum, governor.rate), (2.0, 0.2))
        previous = signal.signal(signal.SIGALRM, lambda *_: governor.halt("shutdown"))
        try:
            signal.setitimer(signal.ITIMER_REAL, 0.2)
            begin = time.monotonic()
            governor.pause(60)
            self.assertLess(time.monotonic() - begin, 10)
            self.assertEqual(governor.halted, "shutdown")
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0)
            signal.signal(signal.SIGALRM, previous)

    def test_result_page_and_source_stop(self):
        marker = b"<footer>Just a moment...</footer>"
        listing = page(card()) + marker
        fetch = Mock(side_effect=[(200, listing, None), (200, marker, None)])
        with TemporaryDirectory() as d, patch.object(storage, "save"):
            governor = Governor(2)
            source = continuous.Source(governor, Path(d), "demo", fetch, lambda _: None)
            self.assertEqual(source.request(None, segments.ROOT)[0], listing)
            stop_file = Path(d) / "source-stop.json"
            self.assertFalse(stop_file.exists())
            with self.assertRaisesRegex(Halt, "source_refusal"):
                source.request(None, segments.ROOT)
            self.assertEqual(
                json.loads(stop_file.read_bytes())["reason"], "source_refusal"
            )

    def test_short_http_body_retries(self):
        with (
            TemporaryDirectory() as d,
            local_site() as (site, fetch),
            patch.object(storage, "save") as save,
        ):
            site.truncate = True
            governor = Governor(2)
            source = continuous.Source(governor, Path(d), "demo", fetch, lambda _: None)
            body, _ = source.request(None, segments.INDEX)
            self.assertIn(b"modeles/demo", body)
            self.assertEqual(
                (len(site.agents), governor.errors, governor.backoff), (2, 1, 2)
            )
            save.assert_called_once()

    def test_shutdown_during_request_delay(self):
        governor = Governor(2)
        fetch = Mock()
        timer = threading.Timer(0.1, os.kill, args=(os.getpid(), signal.SIGTERM))

        def jitter(*_):
            timer.start()
            return 0.5

        def cycle(db, connect, source, args):
            source.request(db, segments.ROOT)

        previous = signal.signal(signal.SIGTERM, lambda *_: governor.halt("shutdown"))
        try:
            with (
                TemporaryDirectory() as d,
                patch.object(storage, "start"),
                patch.object(storage, "finish"),
                patch.object(continuous, "cycle_due", return_value=None),
                patch.object(continuous, "run_cycle", side_effect=cycle),
                patch.object(continuous.random, "uniform", side_effect=jitter),
            ):
                start = time.monotonic()
                with self.assertRaisesRegex(Halt, "shutdown"):
                    continuous.serve(
                        None,
                        None,
                        governor,
                        Path(d),
                        SimpleNamespace(active_limit=1),
                        fetch,
                    )
                self.assertLess(time.monotonic() - start, 1)
                fetch.assert_not_called()
        finally:
            timer.cancel()
            if timer.ident is not None:
                timer.join()
            signal.signal(signal.SIGTERM, previous)

    def test_invalid_benchmark_sizes(self):
        with TemporaryDirectory() as d:
            docker = Path(d) / "docker"
            docker.write_text("#!/bin/sh\necho unexpected-docker >&2\nexit 99\n")
            docker.chmod(0o700)
            for size in (
                "",
                "abc",
                "-1",
                "0",
                "1.5",
                "99999",
                "2000001",
                "18446744073709651616",
            ):
                with self.subTest(size=size):
                    result = subprocess.run(
                        ["bash", "benchmark-migration-009.sh", size],
                        check=False,
                        capture_output=True,
                        env={
                            **os.environ,
                            "PATH": d + ":" + os.environ["PATH"],
                            "PG_TEST_IMAGE": "unused",
                        },
                    )
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(b"100000", result.stderr)
                    self.assertNotIn(b"unexpected-docker", result.stderr)

    def test_transport_edge_cases(self):
        body = page(card().replace("Modèle fictif", "208 Challenge, access denied"))
        replies = [http.client.IncompleteRead(b""), (200, body, None)]

        def fetch(url, form):
            reply = replies.pop(0)
            if isinstance(reply, Exception):
                raise reply
            return reply

        with TemporaryDirectory() as d, patch.object(storage, "save"):
            governor = Governor(1000)
            governor.rate = 1000
            source = continuous.Source(governor, Path(d), "demo", fetch, lambda _: None)
            # A truncated read is transient; a result list naming a
            # "Challenge" edition is not a bot challenge.
            self.assertEqual(source.request(None, segments.ROOT)[0], body)
            self.assertEqual((governor.errors, governor.halted), (1, None))
            replies.append((200, b"<html>Just a moment...</html>", None))
            with self.assertRaisesRegex(Halt, "source_refusal"):
                source.request(None, segments.ROOT)

        with (
            TemporaryDirectory() as d,
            local_site() as (site, fetch),
            patch.object(storage, "save"),
        ):
            site.huge = True
            governor = Governor(1000)
            governor.rate = 1000
            source = continuous.Source(governor, Path(d), "demo", fetch, lambda _: None)
            with self.assertRaisesRegex(Halt, "oversized_page"):
                source.request(None, segments.ROOT)
            self.assertEqual(governor.halted, "oversized_page")

    def test_empty_monthly_limit_is_absent(self):
        for raw, expected in (("", None), ("  ", None), ("5", 5)):
            with patch.dict(os.environ, LEPARKING_MONTHLY_LIMIT=raw):
                self.assertEqual(storage.monthly_limit(), expected)
        with (
            patch.dict(os.environ, LEPARKING_MONTHLY_LIMIT="-1"),
            self.assertRaises(ValueError),
        ):
            storage.monthly_limit()


@unittest.skipUnless(
    os.environ.get("AW0222_TEST_SOCKET"), "requires disposable migrated 009"
)
class WorldSweep(unittest.TestCase):
    def connect(self):
        return psycopg2.connect(
            host=os.environ["AW0222_TEST_SOCKET"],
            user="aw_leparking_writer",
            dbname="aw0211_disposable",
            options="-c search_path=aw_leparking,pg_catalog",
        )

    def test_cycles_and_refusal_resume(self):
        with (
            TemporaryDirectory() as d,
            closing(self.connect()) as db,
            local_site() as (site, fetch),
        ):
            args = SimpleNamespace(
                active_limit=continuous.DEFAULT_ACTIVE_LIMIT,
                streams=3,
                db_gib=10,
                reserve_gib=1,
                retention_days=3,
            )

            def cycle(expected):
                run = str(uuid4())
                storage.start(db, run, archive.now())
                governor = Governor(1000)
                governor.rate = 1000
                source = continuous.Source(
                    governor, Path(d), run, fetch, lambda _: None
                )
                self.assertEqual(
                    continuous.run_cycle(db, self.connect, source, args), expected
                )

            def state():
                with db, db.cursor() as cur:
                    cur.execute(
                        """SELECT count(*) FROM observation WHERE source_listing_id='DEMO0001'"""
                    )
                    n = cur.fetchone()[0]
                    cur.execute(
                        """SELECT last_seen,withdrawn_at IS NOT NULL FROM listing WHERE source_listing_id='DEMO0001'"""
                    )
                    return (n, *cur.fetchone())

            with db, db.cursor() as cur:
                cur.execute(
                    "SELECT coalesce(sum(used),0) FROM quota_usage WHERE month="
                    + storage.MONTH
                )
                previous_usage = cur.fetchone()[0]
            site.statuses = [403]
            with self.assertRaises(Halt):
                cycle("complete")
            cycle("complete")
            one, seen, removed = state()
            self.assertEqual((one, removed), (1, False))
            cycle("complete")
            self.assertEqual(state()[0], 1)
            self.assertGreater(state()[1], seen)
            site.cards = [card(price="9 000 €")]
            cycle("complete")
            self.assertEqual(state()[0], 2)
            site.cards = [card("DEMO0002")]
            site.wrong_total = 1
            cycle("partial")
            self.assertFalse(state()[2])
            site.wrong_total = 0
            cycle("complete")
            self.assertFalse(state()[2])
            with db, db.cursor() as cur:
                cur.execute(
                    "UPDATE listing SET first_seen=least(first_seen,now()-interval '10 days'),last_seen=now()-interval '7 days 23 hours' WHERE source_listing_id='DEMO0001'"
                )
            cycle("complete")
            self.assertFalse(state()[2])
            with db, db.cursor() as cur:
                cur.execute(
                    "UPDATE listing SET first_seen=least(first_seen,now()-interval '10 days'),last_seen=now()-interval '8 days' WHERE source_listing_id='DEMO0001'"
                )
            cycle("complete")
            self.assertTrue(state()[2])
            site.cards = [card(price="9 000 €")]
            cycle("complete")
            self.assertEqual((state()[0], state()[2]), (2, False))
            self.assertTrue(all(f["cur_trie"] == "date" for f in site.forms))
            with db, db.cursor() as cur:
                cur.execute("SELECT used FROM quota_usage WHERE month=" + storage.MONTH)
                self.assertEqual(cur.fetchone()[0], previous_usage + 2)
                cur.execute("SELECT id FROM sweep ORDER BY id DESC LIMIT 1")
                last = cur.fetchone()[0]
                cur.execute(
                    "UPDATE sweep_segment SET head_at=now()-interval '25 hours' WHERE cycle=%s AND state='done'",
                    (last,),
                )
            job, head = continuous.claim(db, last + 1, True)
            self.assertTrue(head)
            self.assertEqual(job["cycle"], last)

            site.cards = [card(price="9 000 €"), card("DEMO0003")]
            site.paginate = site.refuse_second = True
            with self.assertRaises(Halt):
                cycle("complete")
            with db, db.cursor() as cur:
                cur.execute("SELECT cursor_page FROM sweep_segment WHERE state='busy'")
                self.assertEqual(cur.fetchall(), [(2,)])
            offset = len(site.forms)
            cycle("complete")
            self.assertEqual([f["cur_page"] for f in site.forms[offset:]], [2])
            with patch.dict(os.environ, LEPARKING_MONTHLY_LIMIT="1"):
                site.paginate = False
                site.cards = [card("DEMO0004")]
                with self.assertRaisesRegex(Halt, "monthly_quota"):
                    cycle("complete")

            with db, db.cursor() as cur:
                cur.execute(
                    "UPDATE sweep SET started_at=now()-interval '98 hours' WHERE finished_at IS NULL"
                )
            service = Path(d) / "pg_service.conf"
            service.write_text(
                "[reader]\nhost="
                + os.environ["AW0222_TEST_SOCKET"]
                + "\ndbname=aw0211_disposable\nuser=aw_leparking_reader\n"
            )
            with (
                patch.dict(os.environ, PGSERVICEFILE=str(service)),
                patch("sys.argv", ["check_cycle.py", "--service", "reader"]),
            ):
                self.assertEqual(check_cycle.main(), 3)

    def test_two_million_country_scope(self):
        self.assertEqual(continuous.DEFAULT_ACTIVE_LIMIT, 2_000_000)
        self.assertIsNone(continuous.active_limit("unlimited"))
        with self.assertRaises(ValueError):
            continuous.active_limit("0")
        with closing(self.connect()) as db:
            with db, db.cursor() as cur:
                cur.execute(
                    "CREATE TEMP TABLE sweep (LIKE aw_leparking.sweep INCLUDING ALL)"
                )
                cur.execute(
                    "CREATE TEMP TABLE sweep_segment (LIKE aw_leparking.sweep_segment INCLUDING ALL)"
                )
                cur.execute(
                    "INSERT INTO sweep(active_limit,site_expected) VALUES (%s,16000000) RETURNING id",
                    (continuous.DEFAULT_ACTIVE_LIMIT,),
                )
                cycle = cur.fetchone()[0]
                continuous.insert_jobs(
                    cur,
                    cycle,
                    [
                        (
                            {"country": name, "brand": "1"},
                            sweep_plan.priority(name),
                            count,
                        )
                        for name, count in [
                            ("ALLEMAGNE", 13_900_000),
                            ("BELGIQUE", 200_000),
                            ("FRANCE", 1_900_000),
                        ]
                    ],
                )
            france, head = continuous.claim_scope(db, cycle, True)
            self.assertFalse(head)
            self.assertEqual(france["spec"]["country"], "FRANCE")
            self.assertIsNone(continuous.claim_scope(db, cycle, True))
            with db, db.cursor() as cur:
                cur.execute(
                    "UPDATE sweep_segment SET state='done' WHERE key=%s",
                    (france["key"],),
                )
            belgium, _ = continuous.claim_scope(db, cycle, True)
            self.assertEqual(
                (belgium["spec"]["country"], belgium["allowance"]),
                ("BELGIQUE", 100_000),
            )
            with db, db.cursor() as cur:
                cur.execute(
                    "SELECT state FROM sweep_segment WHERE spec->>'country'='ALLEMAGNE'"
                )
                self.assertEqual(cur.fetchone()[0], "outside")

    def test_offline_expiry_respects_collector_lock(self):
        with closing(self.connect()) as db, TemporaryDirectory() as d:
            run = str(uuid4())
            storage.start(db, run, archive.now())
            body = page(card("EXPIRE01"))
            receipt = archive.capture(
                Path(d), run, body, URL, 200, 1, observed_at="2026-01-01T00:00:00Z"
            )
            storage.save(db, receipt, parse(body, URL)[0], 0)
            service = Path(d) / "pg_service.conf"
            service.write_text(
                "[fixture_writer]\nhost="
                + os.environ["AW0222_TEST_SOCKET"]
                + "\ndbname=aw0211_disposable\nuser=aw_leparking_writer\n"
            )
            with patch.dict(os.environ, PGSERVICEFILE=str(service)), db.cursor() as cur:
                cur.execute("SELECT pg_advisory_lock(211,0)")
                check_cycle.expire_when_idle("fixture_writer")
                cur.execute(
                    "SELECT withdrawn_at FROM listing WHERE source_listing_id='EXPIRE01'"
                )
                self.assertIsNone(cur.fetchone()[0])
                cur.execute("SELECT pg_advisory_unlock(211,0)")
                # A projection refresh holds (211,2) for minutes; it must not
                # suppress offline expiry nor the collector's startup gate.
                cur.execute("SELECT pg_advisory_lock(211,2)")
                check_cycle.expire_when_idle("fixture_writer")
                cur.execute("SELECT pg_advisory_unlock(211,2)")
                cur.execute(
                    "SELECT withdrawn_at FROM listing WHERE source_listing_id='EXPIRE01'"
                )
                self.assertIsNotNone(cur.fetchone()[0])

    def test_scoped_pagination_and_active_admission(self):
        with (
            closing(self.connect()) as db,
            TemporaryDirectory() as d,
            local_site() as (site, fetch),
        ):
            with db, db.cursor() as cur:
                cur.execute(
                    "UPDATE listing SET first_seen=least(first_seen,now()-interval '10 days'),last_seen=now()-interval '9 days'"
                )
            args = SimpleNamespace(
                active_limit=2, streams=3, db_gib=10, reserve_gib=1, retention_days=3
            )
            site.cards = [card("SCOPE001"), card("SCOPE002"), card("SCOPE003")]
            site.paginate = True

            def sweep(expected):
                run = str(uuid4())
                storage.start(db, run, archive.now())
                governor = Governor(1000)
                governor.rate = 1000
                source = continuous.Source(
                    governor, Path(d), run, fetch, lambda _: None
                )
                site.forms.clear()
                self.assertEqual(
                    continuous.run_cycle(db, self.connect, source, args), expected
                )
                self.assertEqual(
                    [f["cur_page"] for f in site.forms if f["critere"].get("id_pays")],
                    [1, 2] if site.paginate else [1],
                )
                with db, db.cursor() as cur:
                    cur.execute(
                        "SELECT source_listing_id FROM listing WHERE withdrawn_at IS NULL ORDER BY 1"
                    )
                    self.assertEqual(cur.fetchall(), [("SCOPE001",), ("SCOPE002",)])

            sweep("complete")
            sweep("complete")
            site.paginate = False
            sweep("complete")
            site.cards[0] = card("SCOPE004")
            sweep("complete")
            with db, db.cursor() as cur:
                cur.execute(
                    "SELECT unique_seen,deferred_count FROM sweep ORDER BY id DESC LIMIT 1"
                )
                self.assertEqual(cur.fetchone(), (1, 1))
                cur.execute("SELECT count(*) FROM sweep_deferred")
                self.assertEqual(cur.fetchone()[0], 0)
                cur.execute(
                    "SELECT count(*) FROM observation WHERE source_listing_id IN ('SCOPE003','SCOPE004')"
                )
                self.assertEqual(cur.fetchone()[0], 0)

    def test_old_unchanged_receipt_and_tie(self):
        with closing(self.connect()) as db, TemporaryDirectory() as d:
            run = str(uuid4())
            storage.start(db, run, archive.now())

            def save(price, day, identity):
                body = page(card("TIE00001", price))
                stamp = f"2026-01-{day:02d}T00:00:00Z"
                r = archive.capture(Path(d), run, body, URL, 200, 1, observed_at=stamp)
                r["id"] = f"00000000-0222-4000-8000-{identity:012d}"
                storage.save(db, r, parse(body, URL)[0], 0)

            save("100 €", 1, 1)
            save("100 €", 2, 4)
            save("200 €", 3, 6)
            save("100 €", 2, 4)
            save("200 €", 4, 9)
            save("300 €", 4, 8)
            with db, db.cursor() as cur:
                cur.execute("""SELECT o.price_eur FROM observation o JOIN listing USING(page_id,source_id,source_listing_id)
                        WHERE source_listing_id='TIE00001'""")
                self.assertEqual(cur.fetchall(), [(200,)])
                cur.execute(
                    "SELECT count(*) FROM observation WHERE source_listing_id='TIE00001'"
                )
                self.assertEqual(cur.fetchone()[0], 3)

    def test_deadlines_and_national_priority(self):
        with closing(self.connect()) as db:
            with db, db.cursor() as cur:
                cur.execute(
                    "CREATE TEMP TABLE sweep_segment (LIKE aw_leparking.sweep_segment INCLUDING ALL)"
                )
                cur.execute("CREATE TEMP TABLE sweep(id bigint,started_at timestamptz)")
                cycle = 1
                cur.execute("INSERT INTO sweep VALUES (%s,now())", (cycle,))
                countries = [*segments.PRIORITY, "CANADA"]
                continuous.insert_jobs(
                    cur,
                    cycle,
                    [
                        ({"brand": "1", "country": name}, sweep_plan.priority(name), 40)
                        for name in reversed(countries)
                    ],
                )
                cur.execute(
                    "UPDATE sweep_segment SET due_at=now()+ interval '1 minute' WHERE spec->>'country'='CANADA'"
                )
                cur.execute(
                    "UPDATE sweep_segment SET due_at=now()+ interval '2 days' WHERE spec->>'country'<>'CANADA'"
                )
            actual = [
                continuous.claim(db, cycle, False)[0]["spec"]["country"]
                for _ in countries
            ]
            self.assertEqual(actual, ["CANADA", *segments.PRIORITY])

    def test_head_reads_admit_inside_scope(self):
        with (
            closing(self.connect()) as db,
            TemporaryDirectory() as d,
            local_site() as (site, fetch),
        ):
            with db, db.cursor() as cur:
                cur.execute(
                    "UPDATE listing SET first_seen=least(first_seen,now()-interval '10 days'),last_seen=now()-interval '9 days'"
                )
            args = SimpleNamespace(
                active_limit=10, streams=2, db_gib=10, reserve_gib=1, retention_days=3
            )
            run = str(uuid4())
            storage.start(db, run, archive.now())
            governor = Governor(1000)
            governor.rate = 1000
            source = continuous.Source(governor, Path(d), run, fetch, lambda _: None)
            site.cards = [card("HEADOLD1")]
            self.assertEqual(
                continuous.run_cycle(db, self.connect, source, args), "complete"
            )
            self.assertEqual(source.free_slots, 9)
            tree = segments.document(source.discovery(db, segments.ROOT))
            seed = continuous.reload_fields(tree, 1)

            def head(new, boundary=False):
                site.cards.insert(0, card(new))
                with db, db.cursor() as cur:
                    cur.execute("SELECT max(id) FROM sweep")
                    cycle = cur.fetchone()[0]
                    cur.execute(
                        """UPDATE sweep_segment SET head_at=now()-interval '25 hours',boundary=%s
                        WHERE cycle=%s AND state='done' AND spec ? 'country'""",
                        (boundary, cycle),
                    )
                job, is_head = continuous.claim(db, cycle + 1, True)
                self.assertTrue(is_head)
                continuous.scan(db, source, seed, job["cycle"], job, True, {}, {})
                with db, db.cursor() as cur:
                    cur.execute(
                        """SELECT withdrawn_at IS NULL,sweep_cycle,
                        (SELECT unique_seen FROM sweep WHERE id=%s)
                        FROM listing WHERE source_listing_id=%s""",
                        (cycle, new),
                    )
                    return cur.fetchone()

            # A new organic card at the top of a leaf inside the scope takes a
            # free slot. It counts for the next pass, not for this one.
            self.assertEqual(head("HEADNEW1"), (True, None, 1))
            self.assertEqual(source.free_slots, 8)
            # The boundary leaf keeps its frozen cut, and a full stock admits
            # nothing even inside the scope.
            self.assertIsNone(head("HEADNEW2", boundary=True))
            source.free_slots = 0
            self.assertIsNone(head("HEADNEW3"))
            self.assertEqual(source.free_slots, 0)
            with db, db.cursor() as cur:
                cur.execute(
                    "SELECT count(*) FROM observation WHERE source_listing_id IN ('HEADNEW2','HEADNEW3')"
                )
                self.assertEqual(cur.fetchone()[0], 0)

    def test_waits_four_days_between_passes(self):
        with (
            closing(self.connect()) as db,
            TemporaryDirectory() as d,
            local_site() as (site, fetch),
        ):
            with db, db.cursor() as cur:
                cur.execute(
                    """UPDATE sweep SET started_at=started_at-interval '200 hours',
                    finished_at=coalesce(finished_at,now())-interval '200 hours',
                    status=CASE status WHEN 'complete' THEN status ELSE 'partial' END"""
                )
                cur.execute("SELECT coalesce(max(id),0) FROM sweep")
                base = cur.fetchone()[0]
            site.cards = [card("WAIT0001")]
            args = SimpleNamespace(
                active_limit=None,
                rps=2.5,
                head_rps=0.2,
                streams=2,
                db_gib=10,
                reserve_gib=1,
                retention_days=3,
            )
            governor = Governor(args.rps)
            governor.rate = args.rps
            clock = [datetime.now(UTC)]
            start = clock[0]
            calls = []
            aged: list[bool] = []

            def observed(url, form):
                calls.append((clock[0], governor.maximum))
                return fetch(url, form)

            def pause(seconds):
                with db, db.cursor() as cur:
                    cur.execute("SELECT count(*) FROM sweep WHERE id>%s", (base,))
                    passes = cur.fetchone()[0]
                    if not aged:
                        aged.append(True)
                        cur.execute(
                            "UPDATE sweep_segment SET head_at=now()-interval '25 hours' WHERE cycle=%s AND state='done'",
                            (base + 1,),
                        )
                if passes >= 2:
                    governor.halt("shutdown")
                    return
                self.assertGreater(seconds, 0)
                self.assertLessEqual(seconds, continuous.IDLE_STEP)
                clock[0] += timedelta(seconds=seconds)

            with self.assertRaisesRegex(Halt, "shutdown"):
                continuous.serve(
                    db,
                    self.connect,
                    governor,
                    Path(d),
                    args,
                    observed,
                    lambda _: None,
                    lambda: clock[0],
                    pause,
                )
            with db, db.cursor() as cur:
                cur.execute(
                    "SELECT id,started_at+interval '96 hours',status FROM sweep WHERE id>%s ORDER BY id",
                    (base,),
                )
                (first, due, status), (second, _, _) = cur.fetchall()
                cur.execute(
                    "SELECT count(*) FROM run WHERE status='waiting' AND started_at>=%s",
                    (start - timedelta(minutes=5),),
                )
                waits = cur.fetchone()[0]
            self.assertEqual((status, second), ("complete", first + 1))
            self.assertGreaterEqual(waits, 1)
            heads = [at for at, ceiling in calls if ceiling == args.head_rps]
            full = [at for at, ceiling in calls if ceiling == args.rps]
            # One root discovery and one page-one read, at the low ceiling,
            # strictly between the two passes.
            self.assertEqual(len(heads), 2)
            self.assertTrue(all(start < at < due for at in heads))
            self.assertTrue(full)
            self.assertTrue(all(at == start or at >= due for at in full))
            self.assertTrue(any(at >= due for at in full))
            self.assertEqual(len(full) + len(heads), len(calls))
