import json
import unittest

from lxml import html

import segments
from test_connector import FORM, page


def result(ctx, extra=""):
    return page(
        FORM.replace(
            '{"tab_id":"t0","query":"critères réels","cur_page":1}', json.dumps(ctx)
        )
        + extra
    )


def facet(kind, key, label, size):
    return f"""<li onclick="javascript:ctrl.set_criteria('{kind}',{key},'{label}', this)"><label>{label} ({size})</label></li>"""


class ModelSplit(unittest.TestCase):
    def test_brand_discovery(self):
        src = b'<a href="modeles/demo-two.html"> Demo Two<!-- ignored --></a>'
        self.assertEqual(
            segments.brand_index(src), {"DEMO TWO": segments.ROOT + "demo-two.html"}
        )
        with self.assertRaisesRegex(ValueError, "unrecognized"):
            segments.brand_index(src.replace(b"demo-two", b"../tools/x"))
        selected = """<div id="id_marque"><li class="checked-item"><label>Demo (12)</label></li></div>
        <a onclick="tracker.logLead('x=1&amp;id_marque=87&amp;y=0')"></a>"""
        self.assertEqual(
            segments.resolve_brand(html.fromstring(selected), "DEMO"), "87"
        )
        with self.assertRaisesRegex(ValueError, "identity"):
            segments.resolve_brand(html.fromstring(selected), "OTHER")
        with self.assertRaisesRegex(ValueError, "identity"):
            segments.resolve_brand(
                html.fromstring(selected + selected.replace("87", "88")), "DEMO"
            )
        inputs = (
            '<input name="id_marque" value="12"><input name="bmarque" value="DEMO">'
        )
        self.assertEqual(segments.resolve_brand(html.fromstring(inputs), "DEMO"), "12")

    def test_brand_index_names(self):
        for body in (
            b"",
            b"  ",
            b"<!-- changed -->",
            b'<a href="modeles/demo.html"><img></a>',
            b'<a href="modeles/a.html">Demo</a><a href="modeles/b.html"> DEMO </a>',
        ):
            with (
                self.subTest(body=body),
                self.assertRaisesRegex(ValueError, "unrecognized_page"),
            ):
                segments.brand_index(body)
        self.assertIn(
            "DEMO TWO",
            segments.brand_index(b'<a href="modeles/demo.html">Demo   Two</a>'),
        )
        for source in (
            '<i onclick="x&amp;id_marque=87&amp;y"/>',
            '<input name="id_marque" value="12"><input name="bmarque" value="">',
        ):
            with (
                self.subTest(source=source),
                self.assertRaisesRegex(ValueError, "identity"),
            ):
                segments.resolve_brand(html.fromstring(source), "")

    def test_model_roundtrip(self):
        ctx = {
            "tab_id": "t0",
            "query": "",
            "cur_page": 1,
            "critere": [],
            "sliders": {"millesime": {"min": "2001", "max": "2020"}},
            "nb_results": "10",
        }
        tree = segments.document(result(ctx))
        form = segments.filtered(tree, 5, 6, (2019, 2019), page=3, model=17)
        sent = json.loads(form["ajax"])
        self.assertEqual(
            sent["critere"], {"id_marque": ["5"], "id_pays": ["6"], "id_modele": ["17"]}
        )
        self.assertEqual(json.loads(form["tab"])["t0"]["critere"], sent["critere"])
        for bad in (["18"], "17", [], [17]):
            sent["critere"]["id_modele"] = bad
            with self.assertRaisesRegex(ValueError, "filter_mismatch"):
                segments.check_filter(segments.document(result(sent)), form)
