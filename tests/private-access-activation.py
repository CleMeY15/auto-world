"""Rehearse the TASK-0220 host activation against copies of the installed publisher.

Unprivileged and read-only toward the host and the repository: the owner merge is
simulated in a temporary bare repository that borrows the objects of this clone.
The bench pins the publisher installed on 8 December 2026 at 18:15 UTC. It is
skipped where that publisher is absent, and it must be rerun (and the pins
remeasured) after any other change to the publisher or its policy.

    python3 -I -B tests/private-access-activation.py
    AW_ACCESS_REVISION=<sha> AW_ACCESS_MAIN=origin/main python3 -I -B tests/private-access-activation.py
    AW_ACCESS_SHA=<accepted merge on main> python3 -I -B tests/private-access-activation.py
"""
import hashlib
import importlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[1]
CODE = Path("/usr/local/libexec/aw-private-publish")
POLICY = Path("/etc/aw-private-publish/policy.json")
WEB = Path("/opt/aw-private-web")
UNITS = Path("/etc/systemd/system")
LIVE = Path("/opt/aw-private-product/INSTALLATION.json")
TOOLS = "docs/operations/private-access/"
PATCHED = ("catalog_edge.py", "catalog_stack.py", "stage.py", "admission.py", "catalog_functional.py")
ANALYSER_GATEWAY = "4877a86d9a508fcec3ab4f8ae7e4fbef2b75300c"
PREVIEW_GATEWAY = "221a7e1395c426b237a84fb43c4cc39dddf21eee"
FAVORITES_GATEWAY = "c8467b39edafcd3a3161fb6c41e65f6f31c6396d"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def git(*args, env=None):
    return subprocess.check_output(["git", *args], cwd=REPO, env=env, text=True).strip()


def simulated_merge(main, revision, env):
    tree = git("merge-tree", "--write-tree", main, revision, env=env)
    return git("commit-tree", tree, "-p", main, "-p", revision, "-m", "bench", env=env)


def runbook_block(prefix):
    document = (REPO / "docs/operations/PRIVATE_ACCESS.md").read_text()
    block, = [body for body in re.findall(r"^```bash\n(.*?)^```$", document, re.M | re.S)
              if body.startswith(prefix)]
    return block


def snapshot(root):
    return {str(p.relative_to(root)): digest(p.read_bytes()) for p in sorted(root.rglob("*")) if p.is_file()}


@unittest.skipUnless((CODE / "admission.py").is_file() and POLICY.is_file(), "publisher not installed here")
class AccessActivation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="aw-access-activation-"))
        cls.addClassCleanup(shutil.rmtree, cls.tmp)
        merged = os.environ.get("AW_ACCESS_SHA")
        revision = git("rev-parse", "--verify", (merged or os.environ.get("AW_ACCESS_REVISION", "HEAD")) + "^{commit}")
        cls.repo = cls.tmp / "repo.git"
        subprocess.run(["git", "init", "-q", "--bare", str(cls.repo)], check=True)
        objects = Path(git("rev-parse", "--path-format=absolute", "--git-common-dir")) / "objects"
        (cls.repo / "objects/info/alternates").write_text(str(objects) + "\n")
        cls.env = {**os.environ, "GIT_DIR": str(cls.repo), "GIT_AUTHOR_NAME": "bench", "GIT_AUTHOR_EMAIL": "bench@invalid",
                   "GIT_COMMITTER_NAME": "bench", "GIT_COMMITTER_EMAIL": "bench@invalid"}
        if merged:
            # The owner's merge on main, exactly as the pilot will stage it.
            cls.sha = revision
        else:
            # Simulated owner merge: first parent main, second the reviewed revision.
            main = git("rev-parse", "--verify", os.environ.get("AW_ACCESS_MAIN", "origin/main") + "^{commit}")
            cls.sha = simulated_merge(main, revision, cls.env)
        cls.tools = cls.tmp / "tools"
        cls.tools.mkdir()
        for name in ("stage-host.py", "rehearse-edge.py", "publisher.patch"):
            (cls.tools / name).write_bytes(subprocess.check_output(["git", "show", f"{revision}:{TOOLS}{name}"], cwd=REPO))
        # Private copy of every host input that stage-host reads.
        cls.root = cls.tmp / "root"
        shutil.copytree(CODE, cls.root / CODE.relative_to("/"), ignore=shutil.ignore_patterns("__pycache__", "toolchain"))
        for path in (POLICY, *(WEB / n for n in ("settings.py", "accounts.py", "manage", "nginx.conf")),
                     UNITS / "aw-private-auth.service"):
            target = cls.root / path.relative_to("/")
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(path, target)
        for path in cls.root.rglob("*"):
            if path.is_file():
                path.chmod(path.stat().st_mode | 0o200)
        cls.before = snapshot(cls.root)
        cls.stage = cls.tmp / "stage"
        cls.result = subprocess.run([sys.executable, "-I", "-B", str(cls.tools / "stage-host.py"), cls.sha, str(cls.stage),
                                     "--root", str(cls.root)], env=cls.env, capture_output=True, text=True)

    def test_merge_preserves_divergent_main(self):
        main = git("rev-parse", "origin/main")
        env = {**self.env, "GIT_INDEX_FILE": str(self.tmp / "main.index")}
        git("read-tree", main, env=env)
        marker = "main-only-activation-fixture"
        blob = git("rev-parse", main + ":ROADMAP.md")
        git("update-index", "--add", "--cacheinfo", f"100644,{blob},{marker}", env=env)
        advanced = git("commit-tree", git("write-tree", env=env), "-p", main, "-m", marker, env=env)
        revision = git("rev-parse", "HEAD")
        merge = simulated_merge(advanced, revision, env)
        self.assertEqual(git("show", "-s", "--format=%P", merge, env=env), f"{advanced} {revision}")
        self.assertEqual(git("rev-parse", f"{merge}:{marker}", env=env), blob)

    def staged(self):
        self.assertEqual(self.result.returncode, 0, self.result.stderr)
        return json.loads((self.stage / POLICY.relative_to("/")).read_bytes())

    def blob(self, path):
        return subprocess.check_output(["git", "show", f"{self.sha}:{path}"], cwd=REPO, env=self.env)

    def test_patch_applies_exactly_to_installed_publisher(self):
        copy = self.tmp / "dry-run"
        shutil.copytree(self.root / CODE.relative_to("/"), copy)
        run = subprocess.run(["patch", "--dry-run", "--batch", "--forward", "--fuzz=0", "-p1", "-d", str(copy),
                              "-i", str(self.tools / "publisher.patch")], capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)
        self.assertNotRegex(run.stdout + run.stderr, re.compile("offset|fuzz|reject", re.I))
        self.assertEqual(sorted(re.findall(r"^checking file (\S+)$", run.stdout, re.M)), sorted(PATCHED))

    def test_stage_host_pins_reviewed_bytes(self):
        policy = self.staged()
        original = json.loads((self.root / POLICY.relative_to("/")).read_bytes())
        updated = ("accessRuntimeRevision", "installedFileDigests", "publisherDigests")
        self.assertEqual({k: v for k, v in policy.items() if k not in updated},
                         {k: v for k, v in original.items() if k not in updated})
        self.assertNotIn("accessRuntimeRevision", original)
        self.assertEqual(policy["accessRuntimeRevision"]["sha"], self.sha)
        changed = {k for k, v in policy["publisherDigests"].items() if original["publisherDigests"].get(k) != v}
        self.assertEqual(changed, set(PATCHED))
        pins, old_pins = policy["installedFileDigests"], original["installedFileDigests"]
        self.assertTrue(set(old_pins) <= set(pins))
        self.assertEqual(pins[str(WEB / "nginx.conf")], old_pins[str(WEB / "nginx.conf")])
        for rel in ("settings.py", "accounts.py", "manage"):
            self.assertEqual(pins[str(WEB / rel)], digest(self.blob("infra/private-web/" + rel)), rel)
        files = {"/" + str(p.relative_to(self.stage)): p for p in self.stage.rglob("*") if p.is_file()}
        for path, item in files.items():
            if path.startswith(str(CODE) + "/"):
                self.assertEqual(digest(item.read_bytes()), policy["publisherDigests"][Path(path).name], path)
            elif path != str(POLICY):
                self.assertEqual(digest(item.read_bytes()), pins[path], path)
        self.assertEqual({k for k in pins if pins[k] != old_pins.get(k)}, {p for p in files if p != str(POLICY)
                                                                         and not p.startswith(str(CODE) + "/")})
        edge = (self.stage / CODE.relative_to("/") / "catalog_edge.py").read_text()
        member = digest(self.blob("infra/private-web/nginx.conf"))
        self.assertIn(f"MEMBER_TEMPLATE = '{member}'", edge)
        # The copy is untouched, and its policy still matches it: restoring both is exact.
        self.assertEqual(snapshot(self.root), self.before)
        for name, value in original["publisherDigests"].items():
            self.assertEqual(digest((self.root / CODE.relative_to("/") / name).read_bytes()), value, name)

    def modules(self):
        self.staged()
        for name in ("admission", "catalog_functional", "catalog_edge", "decision_logicielle", "bundle_release",
                     "filesystem"):
            sys.modules.pop(name, None)
        paths = [str(self.stage / CODE.relative_to("/")), str(self.root / CODE.relative_to("/"))]
        sys.path[:0] = paths
        self.addCleanup(lambda: [sys.path.remove(p) for p in paths])
        return importlib.import_module("admission"), importlib.import_module("catalog_functional")

    def test_proposed_policy_admits_merge_as_member_analyser(self):
        admission, functional = self.modules()
        self.assertTrue(admission.__file__.startswith(str(self.stage)))
        policy = self.staged()
        checker = admission.Admission(policy, self.repo)
        tree = checker._tree(self.sha)
        checker._catalog_workflows(self.sha)
        catalog = checker._ui_release(self.sha, tree, policy["catalogUiDelegation"], policy["catalogRelease"])
        gateway = catalog["protectedFiles"]["infra/private-web/gateway.py"]
        self.assertEqual(gateway["blob"], git("rev-parse", f"{self.sha}:infra/private-web/gateway.py", env=self.env))
        installation = {"sourceSha": self.sha, "sourceTree": tree, "catalogFunctionalWebTree": checker._blob(self.sha, "apps/web"),
                        "admission": {"sha": self.sha, "tree": tree, "catalogRelease": catalog}}
        self.assertEqual(functional.classify(installation, self.sha), functional.ANALYSER)
        self.assertIn(functional.ANALYSER, functional.PREVIEW_MODES)
        # Predecessor gateways keep their contracts for prepare and rollback.
        for blob, expected in ((ANALYSER_GATEWAY, functional.ANALYSER), (PREVIEW_GATEWAY, functional.PREVIEW),
                               (FAVORITES_GATEWAY, functional.FAVORITES)):
            known = {ANALYSER_GATEWAY: functional.ANALYSER_GATEWAY_SHA256, PREVIEW_GATEWAY: functional.PREVIEW_GATEWAY_SHA256,
                     FAVORITES_GATEWAY: functional.FAVORITES_GATEWAY_SHA256}[blob]
            files = {**catalog["protectedFiles"], "infra/private-web/gateway.py": {"mode": "100644", "blob": blob, "sha256": known}}
            item = json.loads(json.dumps(installation))
            item["admission"]["catalogRelease"]["protectedFiles"] = files
            self.assertEqual(functional.classify(item, self.sha), expected)

    def test_installed_admission_refuses_merge(self):
        block = runbook_block('python3 -I -B - "$CODE"')
        program = block.split("<<'PYTHON'\n")[1].removesuffix("PYTHON\n")
        subprocess.run([sys.executable, "-I", "-B", "-", str(self.root / CODE.relative_to("/")),
                        str(self.root / POLICY.relative_to("/")), self.sha, str(self.repo)],
                       input=program, text=True, env=self.env, check=True)

    @unittest.skipUnless(LIVE.is_file() and (WEB / "nginx.conf").is_file(), "no installed edge")
    def test_edge_rehearsal_with_staged_publisher(self):
        self.staged()
        member = self.tmp / "member.conf"
        member.write_bytes(self.blob("infra/private-web/nginx.conf"))
        run = subprocess.run([sys.executable, "-I", "-B", str(self.tools / "rehearse-edge.py"),
                              str(self.stage / CODE.relative_to("/")), str(member)], capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    def test_install_and_rollback_restore_exact_digests(self):
        self.staged()
        target = self.tmp / "host"
        shutil.copytree(self.root, target)
        backup = self.tmp / "backup"
        before = backup / "before"
        before.mkdir(parents=True)
        absent, checksums = [], []
        for item in sorted(p for p in self.stage.rglob("*") if p.is_file()):
            rel = item.relative_to(self.stage)
            dest = target / rel
            if dest.exists():
                (before / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(dest, before / rel)
                checksums.append(f"{digest(dest.read_bytes())}  ./{rel}\n")
            else:
                absent.append(f"/{rel}\n")
        (backup / "absent").write_text("".join(absent))
        (backup / "before.sha256").write_text("".join(checksums))
        (backup / "publisher.sha256").write_text("".join(
            f"{value}  /{rel}\n" for rel, value in self.before.items()
            if Path("/", rel).parent == CODE or Path("/", rel) == POLICY))
        # Execute the operator's Bash in a mount namespace containing only fixtures
        # and read-only system binaries. No host state, systemd socket or network.
        state = self.tmp / "state"
        (state / "private").mkdir(parents=True)
        for name in ("operator.lock", "private/lock"):
            (state / name).touch()
        live = target / LIVE.relative_to("/")
        live.parent.mkdir(parents=True)
        record = {"sourceSha": "a" * 40, "buildId": "previous-build"}
        live.write_text(json.dumps(record))
        sandbox = ["bwrap", "--unshare-all", "--die-with-parent", "--ro-bind", "/usr", "/usr",
                   "--symlink", "usr/bin", "/bin", "--symlink", "usr/lib", "/lib",
                   "--symlink", "usr/lib64", "/lib64", "--dev", "/dev", "--proc", "/proc",
                   "--ro-bind", str(self.stage), "/stage", "--bind", str(backup), "/backup", "--bind", str(state), "/var/lib/aw-private-publish"]
        for directory in (Path("/etc"), Path("/opt"), CODE):
            sandbox.extend(["--bind", str(target / directory.relative_to("/")), str(directory)])
        sandbox.extend(["--clearenv", "--setenv", "PATH", "/usr/bin", "--setenv", "B", "/backup", "bash", "-c"])
        save = runbook_block('cat > "$B/identite.py"')
        install_and_fail = """
cp -R /stage/etc/. /etc/
cp -R /stage/opt/. /opt/
cp -R /stage/usr/local/libexec/aw-private-publish/. /usr/local/libexec/aw-private-publish/
prepare() { return 73; }
prepare
exit 0
"""
        failed = subprocess.run([*sandbox, "set -eu\n" + save + install_and_fail])
        self.assertEqual(failed.returncode, 73)
        policy = json.loads((target / POLICY.relative_to("/")).read_bytes())
        for name, value in policy["publisherDigests"].items():
            self.assertEqual(digest((target / CODE.relative_to("/") / name).read_bytes()), value, name)
        for path, value in policy["installedFileDigests"].items():
            if (target / path.lstrip("/")).is_file():
                self.assertEqual(digest((target / path.lstrip("/")).read_bytes()), value, path)
        rollback = "systemctl() { true; }\n" + runbook_block('set -euo pipefail\n: "${B:')
        installed = snapshot(target)
        live.write_text(json.dumps({**record, "buildId": "wrong-build"}))
        self.assertNotEqual(subprocess.run([*sandbox, rollback]).returncode, 0)
        live.write_text(json.dumps(record))
        self.assertEqual(snapshot(target), installed)
        lock = 'exec 7</var/lib/aw-private-publish/operator.lock; flock -x 7; bash -c "$1"'
        self.assertNotEqual(subprocess.run([*sandbox, lock, "bench", rollback]).returncode, 0)
        self.assertEqual(snapshot(target), installed)
        subprocess.run([*sandbox, rollback], check=True)
        self.assertEqual(json.loads(live.read_bytes()), record)
        live.unlink()
        self.assertEqual(snapshot(target), self.before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
