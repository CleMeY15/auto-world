import argparse
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import archive
import cli
from parser import NextPage, parse, result_url

URL = "https://www.leparking.fr/voiture-occasion/marque-modele.html"


def card(key="DEMO0001", price="6 800 €", tools=False):
    href = (
        f"/tools/{key}/0/D/P.html"
        if tools
        else f"/voiture-occasion-detail/exemple/{key}.html"
    )
    return f"""<div class="right-result-bloc"><a class="tag_f_titre" href="{href}">Modèle fictif</a>
      <p class="prix">{price}</p><ul class="info"><li>Hybride</li><li>10 000 km</li>
      <li>2020</li><li>Auto</li><li>75000</li></ul><i class="flag-fr"></i></div>"""


FORM = """<form method="post" id="fullreload" action="/">
<input name="reload" value="1"><input name="ajax" value=""><input name="tab" value=""></form>
<script>
var context={"tab_id":"t0","query":"critères réels","cur_page":1};
var tabs={"t0":{"cur_page":1},"t1":{"cur_page":3}};
</script>"""


def page(cards):
    return ('<div id="resultats">' + cards + "</div>").encode()


class Connector(unittest.TestCase):
    def test_parser(self):
        rows, rejected, _ = parse(
            page(
                card() * 2
                + card("DEMO0002", "", True)
                + "<div hidden>"
                + card("DEMO0003")
                + "</div>"
            ),
            URL,
        )
        self.assertEqual((len(rows), rejected), (2, 0))
        self.assertEqual(
            (rows[0].price_eur, rows[0].mileage_km, rows[0].year, rows[0].country),
            (6800, 10000, 2020, "FR"),
        )
        self.assertIsNone(rows[1].price_eur)
        self.assertEqual(parse(page(card() + card(price="8 000 €")), URL)[:2], ([], 2))
        self.assertEqual(parse(page(""), URL)[:2], ([], 0))

    def test_pagination(self):
        nav = '<ul class="pagin"><li class="btn-next"><a href="?page=2">Suivant</a></li></ul>'
        self.assertEqual(parse(page(nav), URL)[2], NextPage(URL + "?page=2"))
        with self.assertRaisesRegex(ValueError, "pagination_mismatch"):
            parse(page(card() + nav), URL + "?page=2")
        form = FORM
        js = nav.replace("?page=2", "javascript:ctrl.set_pageReload(2)")
        target = parse(page(js + form), URL)[2]
        self.assertEqual(target.url, URL + "?page=2")
        self.assertEqual(
            json.loads(target.form["ajax"]),
            {"tab_id": "t0", "query": "critères réels", "cur_page": 2},
        )
        self.assertEqual(
            json.loads(target.form["tab"]),
            {"t0": {"cur_page": 2}, "t1": {"cur_page": 3}},
        )

    def test_reload_reply_with_empty_tabs(self):
        # Shape of the live reply to the reload POST (2 Dec 2026): tabs is an empty list.
        selected = '<ul class="pagin"><li class="pagin_selected">2</li></ul>'
        nav = '<ul class="pagin"><li class="btn-next"><a href="javascript:ctrl.set_pageReload(3)">Suivant</a></li></ul>'
        reply = FORM.replace(
            'var tabs={"t0":{"cur_page":1},"t1":{"cur_page":3}};', "var tabs = [];"
        ).replace('"cur_page":1}', '"cur_page":2,"cur_trie":"distance","nb_results":9}')
        target = parse(page(selected + card() + nav + reply), URL + "?page=2")[2]
        self.assertEqual(target.url, URL + "?page=3")
        self.assertEqual(json.loads(target.form["ajax"])["cur_page"], 3)
        self.assertEqual(
            json.loads(target.form["tab"]),
            {
                "t0": {
                    "tab_id": "t0",
                    "cur_page": 3,
                    "cur_trie": "distance",
                    "query": "critères réels",
                }
            },
        )
        for broken in ("var tabs = {};", 'var tabs = "t0";'):
            other = reply.replace("var tabs = [];", broken)
            self.assertEqual(
                parse(page(selected + card() + nav + other), URL + "?page=2")[2],
                "unsupported_pagination",
            )

    def test_collect_follows_public_form_and_limits_rows(self):
        nav = '<ul class="pagin"><li class="btn-next"><a href="javascript:ctrl.set_pageReload(2)">2</a></li></ul>'
        reload_form = FORM
        selected = '<ul class="pagin"><li class="pagin_selected">2</li></ul>'
        args = argparse.Namespace(max_listings=2, delay=1, url=[URL])
        with (
            tempfile.TemporaryDirectory() as d,
            patch.object(cli.Fetcher, "get") as get,
            patch.object(cli.Fetcher, "post") as post,
            patch.object(cli.time, "sleep"),
            patch.object(cli.storage, "save") as save,
        ):
            get.return_value = SimpleNamespace(
                status=200, body=page(card() + nav + reload_form)
            )
            post.return_value = SimpleNamespace(
                status=200, body=page(selected + card("DEMO0002") + card("DEMO0003"))
            )
            self.assertEqual(
                cli.collect(None, args, Path(d), str(uuid4())), "limit_reached"
            )
            self.assertEqual(get.call_args.args, (URL,))
            self.assertEqual(post.call_args.args, ("https://www.leparking.fr/",))
            self.assertFalse(post.call_args.kwargs["follow_redirects"])
            self.assertEqual([len(c.args[2]) for c in save.call_args_list], [1, 1])

    def test_server_errors_bounded(self):
        args = argparse.Namespace(max_listings=2, delay=1, url=[URL])
        with (
            tempfile.TemporaryDirectory() as d,
            patch.object(cli, "fetch") as fetch,
            patch.object(cli.time, "sleep") as pause,
            patch.object(cli.storage, "save"),
        ):
            fetch.return_value = SimpleNamespace(status=503, body=b"unavailable")
            self.assertEqual(
                cli.collect(None, args, Path(d), str(uuid4())), "server_error"
            )
            self.assertEqual(fetch.call_count, 3)
            self.assertTrue(all(call.args[0] >= 1 for call in pause.call_args_list))
            self.assertEqual(len(list(Path(d).glob("*.json"))), 3)
            self.assertEqual(len(list(Path(d).glob("*.gz"))), 1)

    def test_only_result_requests(self):
        with patch.object(cli.Fetcher, "get") as get:
            for path in (
                "/tools/DEMO0001/0/D/P.html",
                "/tag/x",
                "/extlink/x",
                "/voiture-occasion/%2e%2e/tools/x",
                "/voiture-occasion-detail/x/DEMO0001.html",
            ):
                with self.assertRaises(ValueError):
                    cli.fetch("https://www.leparking.fr" + path)
            get.assert_not_called()
            cli.fetch(URL)
            self.assertFalse(get.call_args.kwargs["follow_redirects"])
        with self.assertRaises(ValueError):
            result_url(URL + "#!/page2")

    def test_block_stops_after_archiving(self):
        args = argparse.Namespace(max_listings=5000, delay=1, url=[URL, URL])
        for status, body in [
            (403, b"denied"),
            (429, b"slow"),
            (200, b"verify you are human"),
        ]:
            with (
                self.subTest(status=status),
                tempfile.TemporaryDirectory() as d,
                patch.object(cli, "fetch") as fetch,
                patch.object(cli.time, "sleep"),
                patch.object(cli.storage, "save"),
            ):
                fetch.return_value.status = status
                fetch.return_value.body = body
                self.assertEqual(
                    cli.collect(None, args, Path(d), str(uuid4())), "blocked"
                )
                fetch.assert_called_once()
                (blob,) = Path(d).glob("*.gz")
                self.assertEqual(blob.stat().st_mode & 0o777, 0o600)
                self.assertEqual(archive.read_body(Path(d), blob.stem), body)
