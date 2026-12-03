import os
import unittest
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

import psycopg2

import archive
import taxonomy

URL = taxonomy.BASE + "audi.html"


def page(count, labels=""):
    return f"""<link rel="canonical" href="{URL}">
    <section id="large-content"><section class="modeles"><h1>AUDI</h1>
    <p class="number-result">{count} modèle(s) trouvé(s)</p>
    <section class="result-modele clearfix"><ul>{labels}</ul></section>
    </section></section>""".encode()


LABEL = """<li data-id-modele="42"><div class="btn-view-link">
<div class="bg-view-link">A4 AVANT</div></div></li>"""


class Directory(unittest.TestCase):
    def test_normal_and_empty(self):
        self.assertEqual(
            taxonomy.models(page(1, LABEL), "AUDI", URL)[1], [("A4 AVANT", "42")]
        )
        self.assertEqual(taxonomy.models(page(0), "AUDI", URL)[1], [(None, None)])

    def test_unrecognized(self):
        for body in (b"<main/>", page(2, LABEL), page(0).replace(b"AUDI", b"AC")):
            with self.assertRaisesRegex(ValueError, "unrecognized_page"):
                taxonomy.models(body, "AUDI", URL)

    def test_blocked(self):
        with self.assertRaisesRegex(ValueError, "blocked"):
            taxonomy.models(b"<main>challenge-form</main>", "AUDI", URL)

    @unittest.skipUnless(os.environ.get("AW0211_TEST_SOCKET"), "run test-postgres.sh")
    def test_resume_and_replace_as_writer(self):
        with (
            TemporaryDirectory() as tmp,
            closing(
                psycopg2.connect(
                    host=os.environ["AW0211_TEST_SOCKET"],
                    dbname="aw0211_disposable",
                    user="aw_leparking_writer",
                )
            ) as db,
        ):
            root = Path(tmp)
            index = taxonomy.segments.INDEX
            pages = {index: b'<a href="modeles/audi.html">Audi</a>', URL: b"captcha"}
            requested = []

            def request(url):
                requested.append(url)
                body = pages[url]
                return body, archive.capture(root, str(uuid4()), body, url, 200, 0)

            with self.assertRaisesRegex(ValueError, "blocked"):
                taxonomy.refresh(db, root, request)
            pages[URL] = page(1, LABEL)
            taxonomy.refresh(db, root, request)
            self.assertEqual(requested, [index, URL, URL])
            with (
                closing(
                    psycopg2.connect(
                        host=os.environ["AW0211_TEST_SOCKET"],
                        dbname="aw0211_disposable",
                        user="af_rust_export_reader",
                    )
                ) as reader,
                reader.cursor() as cur,
            ):
                cur.execute(
                    "SELECT brand_key, model_key, model_id FROM aw_leparking.taxonomy WHERE source='site'"
                )
                self.assertEqual(cur.fetchall(), [("audi", "a4 avant", "42")])
                pages[URL] = page(0)
                taxonomy.refresh(db, root, request)
                cur.execute(
                    "SELECT brand_key, model_key, model FROM aw_leparking.taxonomy WHERE source='site'"
                )
                self.assertEqual(cur.fetchall(), [("audi", None, None)])


class DirectoryEvidence(unittest.TestCase):
    def test_december_captures(self):
        for slug, count, first in (("audi", 62, "100 AVANT"), ("acrea", 1, "ZEST")):
            body = (
                Path(__file__).parent / "fixtures/taxonomy" / (slug + ".html")
            ).read_bytes()
            display, labels = taxonomy.models(
                body + b"captcha", slug.upper(), taxonomy.BASE + slug + ".html"
            )
            self.assertEqual(
                (display, len(labels), labels[0]), (slug.title(), count, (first, None))
            )

    def test_archived_malformed_cards_and_marked_headings(self):
        for slug, count in (("ford", 193), ("puma", 6), ("ruf", 8)):
            body = (
                Path(__file__).parent / "fixtures/taxonomy" / (slug + ".html")
            ).read_bytes()
            url = taxonomy.BASE + slug + ".html"
            self.assertEqual(len(taxonomy.models(body, slug.upper(), url)[1]), count)
            marker = f"{count} modèle".encode()
            first = body.index(b"<li")
            second = body.index(b"<li", first + 3)
            for damaged in (
                body.replace(marker, f"{count - 1} modèle".encode()),
                body.replace(marker, f"{count + 1} modèle".encode()),
                body[:first] + body[second:],
            ):
                with (
                    self.subTest(slug=slug),
                    self.assertRaisesRegex(ValueError, "unrecognized_page"),
                ):
                    taxonomy.models(damaged, slug.upper(), url)

    def test_archived_brand_displays(self):
        fixture = Path(__file__).parent / "fixtures/taxonomy/display-index.html"
        directory = taxonomy.segments.brand_directory(fixture.read_bytes())
        expected = [
            "AC",
            "AMC",
            "BAW",
            "BMW",
            "BSA",
            "BYD",
            "DAF",
            "EMW",
            "FAW",
            "FSO",
            "GAZ",
            "GMC",
            "IFA",
            "IZH",
            "JAC",
            "KTM",
            "MG",
            "NIO",
            "NSU",
            "ORA",
            "PGO",
            "TVR",
            "UAZ",
            "UMM",
            "XEV",
            "ZAZ",
            "ZIL",
        ]
        expected += [
            "Chappe et Gessalin",
            "Lynk and Co",
            "MAN Truck",
            "RAM Trucks",
            "GAC Motor",
            "ZX Auto",
            "HRG Engineering Company",
        ]
        for display in expected:
            brand = display.upper()
            self.assertEqual(taxonomy.display_name(brand, directory[brand][1]), display)

    def test_display(self):
        fixture = Path(__file__).parent / "fixtures/taxonomy/index.html"
        directory = taxonomy.segments.brand_directory(fixture.read_bytes())
        self.assertEqual(
            [label for _, label in directory.values()],
            ["AUDI", "KTM", "LAND ROVER", "MC LAREN"],
        )
        self.assertEqual(taxonomy.display_name(directory["MC LAREN"][1]), "McLaren")
        for expected in (
            "KTM",
            "NSU",
            "BMW",
            "MG",
            "DS",
            "GMC",
            "AMC",
            "TVR",
            "BYD",
            "MAN",
            "DAF",
            "McLaren",
            "MCC",
            "MCW",
            "MV Agusta",
            "Mercedes-Benz",
            "Land Rover",
            "Alfa Romeo",
            "Rolls-Royce",
            "Ssangyong",
            "Audi",
            "Volvo",
            "Ford",
        ):
            with self.subTest(expected=expected):
                self.assertEqual(taxonomy.display_name(expected.upper()), expected)

    def test_expired_checkpoint(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            checkpoint = root / "taxonomy.checkpoint"
            checkpoint.write_text("obsolete contents")
            os.utime(checkpoint, (1, 1))

            def request(url):
                self.assertEqual(url, taxonomy.segments.INDEX)
                raise ValueError("blocked")

            with self.assertRaisesRegex(ValueError, "blocked"):
                taxonomy.refresh(None, root, request)

    def test_damaged_checkpoint_refetches_and_repairs_blob(self):
        import json

        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            index = taxonomy.segments.INDEX
            requested = []

            def request(url):
                requested.append(url)
                if url != index:
                    raise ValueError("blocked")
                body = b'<a href="modeles/audi.html">AUDI</a>'
                return body, archive.capture(root, str(uuid4()), body, url, 200, 0)

            with self.assertRaisesRegex(ValueError, "blocked"):
                taxonomy.refresh(None, root, request)
            digest = json.loads((root / "taxonomy.checkpoint").read_bytes())[index][
                "sha256"
            ]
            (root / (digest + ".gz")).write_bytes(b"damaged")
            for _ in range(2):
                with self.assertRaisesRegex(ValueError, "blocked"):
                    taxonomy.refresh(None, root, request)
            self.assertEqual(requested, [index, URL, index, URL, URL])
            self.assertIn(b"AUDI", archive.read_body(root, digest))

    def test_cli_wiring(self):
        import json
        from unittest.mock import MagicMock, patch

        import cli

        with (
            TemporaryDirectory() as tmp,
            (
                patch(
                    "sys.argv",
                    ["cli", "--service", "example", "taxonomy", "--archive", tmp],
                )
            ),
            patch.object(cli.psycopg2, "connect", return_value=MagicMock()),
            patch.object(cli.storage, "start"),
            patch.object(cli.storage, "save"),
            patch.object(cli.storage, "finish"),
            patch.object(cli.time, "sleep") as sleep,
            patch.object(cli.Fetcher, "get") as get,
        ):
            get.side_effect = [
                type("Response", (), {"body": body, "status": status})
                for body, status in [
                    (b'<a href="modeles/audi.html">AUDI</a>', 200),
                    (b"", 503),
                ]
            ]
            self.assertEqual(cli.main(), 2)
            self.assertEqual(
                [call.args[0] for call in get.call_args_list],
                [taxonomy.segments.INDEX, URL],
            )
            self.assertTrue(
                all(call.kwargs["retries"] == 1 for call in get.call_args_list)
            )
            self.assertEqual(sleep.call_count, 2)
            self.assertTrue(all(call.args[0] >= 1.5 for call in sleep.call_args_list))
            (Path(tmp) / "taxonomy.checkpoint").write_text("{")
            with self.assertRaises(json.JSONDecodeError):
                cli.main()


@unittest.skipUnless(os.environ.get("AW0211_TEST_SOCKET"), "run test-postgres.sh")
class Publication(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

        def connect(user):
            db = psycopg2.connect(
                host=os.environ["AW0211_TEST_SOCKET"],
                dbname="aw0211_disposable",
                user=user,
            )
            self.addCleanup(db.close)
            return db

        self.writer = connect("aw_leparking_writer")
        self.reader = connect("af_rust_export_reader")
        self.pages: dict[str, bytes] = {}
        self.receipt: dict = {}
        self.errors: dict[str, str] = {}
        self.requested: list[str] = []
        self.brands: dict[str, str] = {}

    def add_brand(self, slug, name, labels=LABEL):
        self.brands[slug] = name
        url = taxonomy.BASE + slug + ".html"
        self.pages[url] = (
            page(labels.count("<li"), labels)
            .replace(URL.encode(), url.encode())
            .replace(b"AUDI", name.encode())
        )

    def publish(self):
        self.pages[taxonomy.segments.INDEX] = (
            "".join(
                f'<a href="modeles/{slug}.html">{name}</a>'
                for slug, name in self.brands.items()
            ).encode()
            + b"captcha"
        )

        def request(url):
            self.requested.append(url)
            if url in self.errors:
                raise ValueError(self.errors[url])
            if url not in self.pages:
                raise ValueError("http_error")
            body = self.pages[url]
            return body, archive.capture(self.root, str(uuid4()), body, url, 200, 0)

        taxonomy.refresh(self.writer, self.root, request, self.receipt)

    def snapshot(self):
        with self.reader.cursor() as cur:
            cur.execute(
                "SELECT brand,brand_display,model,seen_at FROM aw_leparking.taxonomy ORDER BY brand,model"
            )
            return cur.fetchall()

    def test_model_collision(self):
        self.add_brand(
            "bmw",
            "BMW",
            LABEL.replace("A4 AVANT", "SÉRIE 3") + LABEL.replace("A4 AVANT", "SERIE 3"),
        )
        self.publish()
        self.assertEqual([r[:3] for r in self.snapshot()], [("BMW", "BMW", "SÉRIE 3")])
        self.assertEqual(self.receipt["collisions"], 1)

    def test_brand_collision(self):
        self.add_brand("ac", "ÁC", "")
        self.add_brand("ac-two", "AC", "")
        self.publish()
        self.assertEqual([r[:3] for r in self.snapshot()], [("ÁC", "Ác", None)])
        self.assertEqual(self.receipt["collisions"], 1)

    def test_failure_threshold_and_preservation(self):
        for i in range(20):
            self.add_brand(f"brand-{i}", f"BRAND {i}")
        self.publish()
        original = self.snapshot()
        del self.pages[taxonomy.BASE + "brand-0.html"]
        self.publish()
        self.assertEqual(self.receipt["failed_brands"], ["BRAND 0"])
        self.assertEqual(original[0], self.snapshot()[0])
        del self.brands["brand-0"]
        self.brands["new"] = "NEW"
        self.publish()
        self.assertEqual(self.snapshot()[-1][:3], ("NEW", "New", None))
        before = self.snapshot()
        self.pages[taxonomy.BASE + "brand-1.html"] = b"<main>unknown</main>"
        with self.assertRaisesRegex(ValueError, "too_many_failed_brands"):
            self.publish()
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(self.receipt["failed_brands"], ["BRAND 1", "NEW"])
        self.pages[taxonomy.BASE + "brand-1.html"] = b"captcha"
        with self.assertRaisesRegex(ValueError, "blocked"):
            self.publish()
        self.assertEqual(self.snapshot(), before)

    def test_server_failure_budget_and_resume(self):
        for i in range(20):
            self.add_brand(f"brand-{i}", f"Brand {i}")
        urls = [taxonomy.BASE + slug + ".html" for slug in self.brands]
        self.errors[urls[1]] = "server_error"
        self.publish()
        original = self.snapshot()
        self.assertEqual(len(original), 20)
        self.assertEqual(self.receipt["failed_brands"], ["BRAND 1"])
        self.assertIn(("BRAND 1", "Brand 1", None), [row[:3] for row in original])
        for error in ("server_error", "http_error", "unrecognized_page"):
            self.requested.clear()
            self.errors[urls[2]] = error
            with self.assertRaisesRegex(ValueError, "too_many_failed_brands"):
                self.publish()
            expected = (
                [taxonomy.segments.INDEX, urls[0]] if error == "server_error" else []
            ) + urls[1:3]
            self.assertEqual(self.requested, expected)
            self.assertEqual(self.snapshot(), original)
        self.errors.clear()
        self.requested.clear()
        self.publish()
        self.assertEqual(self.requested, urls[1:])
        self.assertEqual(self.receipt["failed_brands"], [])
        self.assertEqual(len(self.snapshot()), 20)
        self.assertTrue(all(row[2] == "A4 AVANT" for row in self.snapshot()))

    def test_index_display_precedes_heading(self):
        self.add_brand("audi", "AuDi")
        self.pages[URL] = page(0)
        self.publish()
        self.assertEqual(self.snapshot()[0][:3], ("AUDI", "AuDi", None))
