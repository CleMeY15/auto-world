import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from curl_cffi.requests import exceptions

import archive
import cli
import segments
from parser import parse, result_url
from test_connector import FORM, URL, card, page


def nav(n):
    return f'<a rel="next" href="?page={n}">suite</a>'


def selected(n):
    return f'<div class="pagin"><b class="pagin_selected">{n}</b></div>'


class Regressions(unittest.TestCase):
    def collect(self, responses, urls=(URL,), pages=500, limit=10):
        args = SimpleNamespace(max_listings=limit, max_pages=pages, delay=1, url=urls)
        replies = [
            SimpleNamespace(status=r[0], body=r[1]) if isinstance(r, tuple) else r
            for r in responses
        ]
        with (
            tempfile.TemporaryDirectory() as d,
            patch.object(cli, "fetch", side_effect=replies) as fetch,
            patch.object(cli.time, "sleep"),
            patch.object(cli.storage, "save") as save,
        ):
            status = cli.collect(None, args, Path(d), "test")
            ids = [
                row.source_listing_id
                for call in save.call_args_list
                for row in call.args[2]
            ]
            return status, fetch.call_count, ids

    def test_repeat(self):
        first = page(card() + nav(2))
        for second in (
            first,
            page(card() + selected(2)),
            page(selected(2) + nav(3)),
            page(nav(3)),
        ):
            with self.subTest(second=second):
                self.assertEqual(
                    self.collect([(200, first), (200, second)]),
                    ("repeated_page", 2, ["DEMO0001"]),
                )

    def test_get_progress(self):
        self.assertEqual(result_url(URL + "?page=1"), URL)
        for n in (1, 3):
            self.assertEqual(parse(page(nav(n)), URL)[2], "unsupported_pagination")

    def test_seed_alias_only_once(self):
        self.assertEqual(
            self.collect([(200, page(card()))], urls=(URL, URL + "?page=1")),
            ("complete", 1, ["DEMO0001"]),
        )

    def test_repeat_continues_other_search(self):
        body = page(card() + nav(2))
        self.assertEqual(
            self.collect(
                [(200, body), (200, body), (200, page(card("DEMO0002")))],
                urls=(URL, URL.replace("modele", "autre")),
            ),
            ("repeated_page", 3, ["DEMO0001", "DEMO0002"]),
        )

    def test_page_cap(self):
        self.assertEqual(
            self.collect([(200, page(card() + nav(2)))], pages=1),
            ("page_limit_reached", 1, ["DEMO0001"]),
        )

    def test_run_budget(self):
        self.assertEqual(
            self.collect(
                [(200, page(card())), (200, page(card() + card("DEMO0002")))],
                urls=(URL, URL.replace("modele", "autre")),
                limit=3,
            ),
            ("complete", 2, ["DEMO0001", "DEMO0002"]),
        )

    def test_hidden_form(self):
        form = FORM.replace("<form ", '<form style="display:none" ').replace(
            "</form>", '<input name="filter" value="used"></form>'
        )
        body = page(
            form + nav(2).replace("?page=2", "javascript:ctrl.set_pageReload(2)")
        )
        target = parse(body, URL)[2]
        with patch.object(cli.Fetcher, "post") as post:
            cli.fetch(target.url, target.form)
            self.assertEqual(post.call_args.kwargs["data"]["filter"], "used")

    def test_hidden_root(self):
        with self.assertRaisesRegex(ValueError, "unrecognized_page"):
            parse(b"<html hidden></html>", URL)

    def test_block(self):
        self.assertEqual(
            self.collect(
                [(200, page(card().replace("Modèle fictif", "Access denied")))]
            ),
            ("complete", 1, ["DEMO0001"]),
        )
        self.assertEqual(self.collect([(503, b"cf-turnstile")]), ("blocked", 1, []))

    def test_transport(self):
        for error in (exceptions.ChunkedEncodingError, exceptions.IncompleteRead):
            self.assertEqual(
                self.collect([error("transfer interrupted"), (200, page(card()))]),
                ("complete", 2, ["DEMO0001"]),
            )
        self.assertEqual(
            self.collect([exceptions.CertificateVerifyError("invalid certificate")]),
            ("tls_error", 1, []),
        )

    def test_fields(self):
        self.assertEqual(
            parse(page(card().replace("<li>Auto</li>", "")), URL)[:2], ([], 1)
        )
        self.assertNotIn(
            "\x01", parse(page(card().replace("fictif", "fic\x01tif")), URL)[0][0].title
        )

    def test_private_directory(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / ".git").mkdir()
            (root / "link").symlink_to(root)
            for path in (root / ".git" / "archive", root / "link"):
                with self.assertRaises(ValueError):
                    archive.archive_root(path)
            (root / ".git").rmdir()
            with self.assertRaises(ValueError):
                archive.archive_root(root / "link")
            root.chmod(0o755)
            with self.assertRaises(ValueError):
                archive.archive_root(root)

    def test_prune(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            record = archive.capture(root, "run", b"a", URL, 200, 1)
            other = archive.capture(root, "run", b"a", URL, 200, 1)
            blob = root / (record["sha256"] + ".gz")
            expired = root / (other["id"] + ".json")
            for path in (blob, expired):
                os.utime(path, (0, 0))
            archive.prune(root, 30)
            self.assertTrue(blob.exists())
            self.assertFalse(expired.exists())
            os.utime(root / (record["id"] + ".json"), (0, 0))
            archive.prune(root, 30)
            self.assertFalse(blob.exists())

    def test_registry_gate(self):
        cli.check_declaration()
        with (
            patch.object(cli.storage, "SOURCE", "unexpected"),
            self.assertRaisesRegex(ValueError, "registry_changed"),
        ):
            cli.check_declaration()

    def test_incomplete_search_context(self):
        # Recognized page (#resultats and #fullreload) whose context lacks
        # nb_results or the year slider: classified, never a KeyError.
        good = '{"tab_id":"t0","query":"q","cur_page":1,"critere":[],"nb_results":"2","sliders":{"millesime":{"min":"2000","max":"2020"}}}'
        base = '{"tab_id":"t0","query":"critères réels","cur_page":1}'
        variants = {
            "no nb_results": good.replace(',"nb_results":"2"', ""),
            "no sliders": good.replace(
                ',"sliders":{"millesime":{"min":"2000","max":"2020"}}', ""
            ),
            "nb_results not numeric": good.replace(
                '"nb_results":"2"', '"nb_results":"beaucoup"'
            ),
            "max not numeric": good.replace('"max":"2020"', '"max":null'),
            "nb_results overflow": good.replace(
                '"nb_results":"2"', '"nb_results":1e309'
            ),
        }
        form = {"ajax": good, "tab": "{}"}
        tree = segments.document(page(FORM.replace(base, good)))
        self.assertEqual(segments.check_filter(tree, form), 2)
        for name, ctx in variants.items():
            with self.subTest(name):
                tree = segments.document(page(FORM.replace(base, ctx)))
                with self.assertRaisesRegex(ValueError, "^unrecognized_page$"):
                    segments.check_filter(tree, form)
