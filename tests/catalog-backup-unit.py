"""Regression tests for verifier capacity and restore diagnostics."""
import contextlib
import io
import json
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest
from unittest.mock import patch, Mock, MagicMock

catalog = runpy.run_path("scripts/ops/catalog-backup/catalog.py")


class BackupTests(unittest.TestCase):
    def test_termination_race_and_residual(self):
        for remaining in (0, 1):
            with self.subTest(remaining=remaining), tempfile.TemporaryDirectory() as root:
                def fake_docker(*args, stdout=None, input=None):
                    if stdout is not None:
                        stdout.write(b"dump")
                        return
                    query, where = input.split(b" FROM ")
                    app = dump.call_args_list[0].args[3].removeprefix("PGAPPNAME=")
                    self.assertEqual(where, f"pg_stat_activity WHERE application_name = '{app}';\n".encode())
                    if query == b"SELECT pg_terminate_backend(pid, 10000)":
                        return Mock(stdout=b"f\n")
                    self.assertEqual(query, b"SELECT count(*)")
                    return Mock(stdout=str(remaining).encode())

                session = MagicMock(returncode=0)
                session.stdout.readline.return_value = b"AB-CD\n"
                session.communicate.return_value = (b"10\n", None)
                dump = Mock(side_effect=fake_docker)
                rotate = Mock()
                with patch("subprocess.Popen") as popen, patch.dict(
                    catalog["backup"].__globals__, docker=dump, require_space=Mock(), rotate=rotate
                ):
                    popen.return_value.__enter__.return_value = session
                    with (self.assertRaisesRegex(ValueError, "connections remain") if remaining else contextlib.nullcontext()):
                        catalog["backup"](Path(root), "fixture")
                self.assertEqual(dump.call_count, 4)
                rotate.assert_called_once_with(Path(root))
                self.assertEqual(len(list(Path(root).glob("*/receipt.json"))), 1)

    def test_cleanup_preserves_sigterm(self):
        interrupted = SystemExit(143)
        failure = subprocess.CalledProcessError(1, ["docker"])
        journal = io.StringIO()
        with tempfile.TemporaryDirectory() as root, contextlib.redirect_stderr(journal), patch.dict(
            catalog["backup"].__globals__, require_space=Mock(), docker=Mock(side_effect=[interrupted, failure, failure])
        ):
            with self.assertRaises(SystemExit) as caught:
                catalog["backup"](Path(root), "fixture")
            self.assertIs(caught.exception, interrupted)
            self.assertEqual(list(Path(root).iterdir()), [])
            self.assertIn("termination failed", journal.getvalue())


class VerificationTests(unittest.TestCase):
    def test_capacity(self):
        for receipt, margin in [({"database_size_bytes": 31}, 47), ({}, 18)]:
            with self.subTest(receipt=receipt), tempfile.TemporaryDirectory() as root:
                path = Path(root) / "20200101T000000Z"
                path.mkdir(mode=0o700)
                (path / "receipt.json").write_text(json.dumps(receipt))
                (path / "autoworld.dump").write_bytes(b"abc")
                required = 10 * 1024**3 + margin
                with patch("shutil.disk_usage", return_value=Mock(free=required - 1)), patch.dict(
                    catalog["verify"].__globals__, docker=Mock(return_value=Mock(stdout=b"/fixture")), clear_orphans=Mock()
                ):
                    with self.assertRaisesRegex(ValueError, f"{required} required"):
                        catalog["verify"](Path(root), "fixture")

    def test_copy_context(self):
        err = subprocess.CalledProcessError(1, ["docker"], stderr=b"pg_restore: error: COPY failed\nCONTEXT: COPY: private value\ncontinued value")
        journal = io.StringIO()
        with patch("subprocess.run", side_effect=err), contextlib.redirect_stderr(journal):
            with self.assertRaises(subprocess.CalledProcessError):
                catalog["docker"]("exec")
        self.assertEqual(journal.getvalue(), "pg_restore: error: COPY failed\n")


if __name__ == "__main__":
    unittest.main()
