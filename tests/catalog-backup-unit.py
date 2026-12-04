"""Regression tests for verifier capacity and restore diagnostics."""
import contextlib
import io
import json
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest
from unittest.mock import patch, Mock

catalog = runpy.run_path("scripts/ops/catalog-backup/catalog.py")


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
