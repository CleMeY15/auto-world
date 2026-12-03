"""Checks the pre-build source report against independent Git and TAR fixtures."""
import hashlib
import io
import json
import os
from pathlib import Path
import shlex
import subprocess
import sys
import tarfile
import tempfile
import unittest


VERIFY = Path(__file__).resolve().parents[1] / "catalog/verify-source.py"


class CatalogSourceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.repo = self.directory / "repo"
        self.repo.mkdir()
        self.archive = self.directory / "source.tar"
        self.env = {**os.environ, "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": os.devnull,
                    "GIT_AUTHOR_NAME": "Fixture", "GIT_AUTHOR_EMAIL": "fixture@example.invalid",
                    "GIT_COMMITTER_NAME": "Fixture", "GIT_COMMITTER_EMAIL": "fixture@example.invalid"}
        self.git("init", "--quiet")
        for name, content in {"entry": "original bytes\n", "run.sh": "exit 0\n",
                              "retired": "old\n", "stable": "same\n"}.items():
            (self.repo / name).write_text(content, encoding="utf-8")
        self.base = self.commit()

    def git(self, *args, input_data=None):
        return subprocess.check_output(["git", "-C", str(self.repo), *args], env=self.env, input=input_data)

    def commit(self):
        self.git("add", "-A")
        self.git("commit", "-qm", "fixture")
        return self.git("rev-parse", "HEAD").decode().strip()

    def export(self, revision):
        data = self.git("archive", "--format=tar", revision)
        self.archive.write_bytes(data)
        return data

    def check_archive(self, revision, *, base=None):
        return subprocess.run([sys.executable, "-I", str(VERIFY), "--repository", str(self.repo),
                               "--base", base or self.base, "--revision", revision, "--archive", str(self.archive)],
                              cwd=self.directory, env=self.env, capture_output=True)

    def assert_rejected(self, result):
        self.assertNotEqual(result.returncode, 0, result.stdout)
        if result.stdout.strip():
            self.assertNotIn(b'"changes"', result.stdout)

    def blob(self, revision, path, mode="100644"):
        return {"mode": mode, "oid": self.git("rev-parse", f"{revision}:{path}").decode().strip()}

    def test_complete_delta_from_archive_not_worktree(self):
        (self.repo / "entry").write_bytes(b"new bytes\n")
        (self.repo / "retired").unlink()
        (self.repo / "run.sh").chmod(0o755)
        connector = "connectors/échantillon"
        (self.repo / "connectors").mkdir()
        (self.repo / connector).write_bytes(b"\x00\xff\x00")
        revision = self.commit()
        data = self.export(revision)
        (self.repo / "entry").write_bytes(b"unpublished edit\n")
        (self.repo / "untracked").touch()
        result = self.check_archive(revision)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        for name, commit in (("base", self.base), ("revision", revision)):
            self.assertEqual(report[name]["commit"], commit)
            self.assertEqual(report[name]["tree"], self.git("rev-parse", commit + "^{tree}").decode().strip())
        self.assertEqual(report["fileCount"], 4)
        self.assertEqual(report["archiveSha256"], hashlib.sha256(data).hexdigest())
        expected = [
            {"path": connector, "before": None, "after": self.blob(revision, connector)},
            {"path": "entry", "before": self.blob(self.base, "entry"), "after": self.blob(revision, "entry")},
            {"path": "retired", "before": self.blob(self.base, "retired"), "after": None},
            {"path": "run.sh", "before": self.blob(self.base, "run.sh"), "after": self.blob(revision, "run.sh", "100755")},
        ]
        self.assertEqual(sorted(report["changes"], key=lambda row: row["path"]), expected)

    def test_abbreviated_commit_rejected_for_either_endpoint(self):
        self.export(self.base)
        for base, revision in ((self.base[:8], self.base), (self.base, self.base[:8])):
            with self.subTest(base=base, revision=revision):
                self.assert_rejected(self.check_archive(revision, base=base))

    def test_tampering_with_payload_member_list_or_archive_boundary(self):
        data = self.export(self.base)
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:") as archive:
            entry = archive.getmember("entry")
            final = archive.getmembers()[-1]
        entry_end = entry.offset_data + (entry.size + 511) // 512 * 512
        trailer = final.offset_data + (final.size + 511) // 512 * 512
        variants = {
            "changed payload": data[:entry.offset_data] + b"X" + data[entry.offset_data + 1:],
            "omitted member": data[:entry.offset] + data[entry_end:],
            "duplicate member": data[:trailer] + data[entry.offset:entry_end] + data[trailer:],
            "truncated inside payload": data[:entry.offset_data + 1],
            "appended data": data + b"extra",
            "appended zero block": data + bytes(512),
        }
        for name, variant in variants.items():
            with self.subTest(name=name):
                self.archive.write_bytes(variant)
                self.assert_rejected(self.check_archive(self.base))

    def test_export_ignore_and_export_subst_do_not_hide_git_inputs(self):
        for attribute, content in (("export-ignore", "omitted"), ("export-subst", "$Format:%H$")):
            with self.subTest(attribute=attribute):
                (self.repo / ".gitattributes").write_text("entry " + attribute + "\n", encoding="ascii")
                (self.repo / "entry").write_text(content, encoding="ascii")
                revision = self.commit()
                self.export(revision)
                self.assert_rejected(self.check_archive(revision))

    def test_gitlink_requires_more_than_a_directory_entry(self):
        self.git("update-index", "--add", "--cacheinfo", "160000", self.base, "submodule")
        self.git("commit", "-qm", "gitlink")
        revision = self.git("rev-parse", "HEAD").decode().strip()
        self.export(revision)
        self.assert_rejected(self.check_archive(revision))

    def test_empty_git_tree_is_reported_on_removal_and_refused_when_missing_from_tar(self):
        empty = self.git("mktree", input_data=b"").decode().strip()
        original = self.git("ls-tree", self.base)
        with_empty = self.git("mktree", input_data=original + f"040000 tree {empty}\tempty\n".encode()).decode().strip()
        added = self.git("commit-tree", with_empty, "-p", self.base, "-m", "add empty tree").decode().strip()
        self.export(added)
        with tarfile.open(self.archive) as archive:
            self.assertNotIn("empty", archive.getnames())
        self.assert_rejected(self.check_archive(added))
        original_tree = self.git("rev-parse", self.base + "^{tree}").decode().strip()
        removed = self.git("commit-tree", original_tree, "-p", added, "-m", "remove empty tree").decode().strip()
        self.export(removed)
        result = self.check_archive(removed, base=added)
        self.assertEqual(result.returncode, 0, result.stderr)
        report = json.loads(result.stdout)
        self.assertEqual(report["fileCount"], 4)
        self.assertEqual(report["changes"], [
            {"path": "empty", "before": {"mode": "040000", "oid": empty}, "after": None},
        ])

    def test_source_repository_smudge_filter_is_not_executed(self):
        (self.repo / ".gitattributes").write_text("entry filter=witness\n", encoding="ascii")
        revision = self.commit()
        original = self.export(revision)
        witness = self.directory / "filter-was-called"
        self.git("config", "filter.witness.smudge", f"touch {shlex.quote(str(witness))} && cat")
        result = self.check_archive(revision)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse(witness.exists())
        self.assertEqual(self.git("archive", "--format=tar", revision), original)
        self.assertTrue(witness.is_file())

    def test_symbolic_link_matches_git_blob_even_if_target_is_absent(self):
        (self.repo / "alias").symlink_to("missing-target")
        revision = self.commit()
        self.export(revision)
        result = self.check_archive(revision)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["changes"], [
            {"path": "alias", "before": None, "after": self.blob(revision, "alias", "120000")},
        ])


if __name__ == "__main__":
    unittest.main()
