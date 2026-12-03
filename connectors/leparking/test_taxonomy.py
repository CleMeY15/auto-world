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
            taxonomy.models(page(1, LABEL), "AUDI", URL), [("A4 AVANT", "42")]
        )
        self.assertEqual(taxonomy.models(page(0), "AUDI", URL), [(None, None)])

    def test_unrecognized(self):
        for body in (b"<main/>", page(2, LABEL), page(0).replace(b"AUDI", b"AC")):
            with self.assertRaisesRegex(ValueError, "unrecognized_page"):
                taxonomy.models(body, "AUDI", URL)

    def test_blocked(self):
        with self.assertRaisesRegex(ValueError, "blocked"):
            taxonomy.models(page(0) + b"challenge-form", "AUDI", URL)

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
                    "SELECT brand_key, model_key, model_id FROM aw_leparking.taxonomy"
                )
                self.assertEqual(cur.fetchall(), [("audi", "a4 avant", "42")])
                pages[URL] = page(0)
                taxonomy.refresh(db, root, request)
                cur.execute(
                    "SELECT brand_key, model_key, model FROM aw_leparking.taxonomy"
                )
                self.assertEqual(cur.fetchall(), [("audi", None, None)])
