"""Rehearse the TASK-0220 host activation against copies of the installed publisher.

Unprivileged and read-only toward the host and the repository: the owner merge is
simulated in a temporary bare repository that borrows the objects of this clone.
The bench pins the publisher installed on 8 December 2026 at 18:15 UTC. It is
skipped where that publisher is absent, and it must be rerun (and the pins
remeasured) after any other change to the publisher or its policy.
For a historical replay, AW_ACCESS_FIXTURE must be a trusted copy of that
pre-activation root, including the predecessor's sealed edge inputs. Never
combine AW_ACCESS_SHA with either simulated-merge selector.

    python3 -I -B tests/private-access-activation.py
    AW_ACCESS_REVISION=<sha> AW_ACCESS_MAIN=origin/main python3 -I -B tests/private-access-activation.py
    AW_ACCESS_FIXTURE=<pre-activation root> AW_ACCESS_MAIN=8b3171ae^1 AW_ACCESS_REVISION=8b3171ae^2 python3 -I -B tests/private-access-activation.py
    AW_ACCESS_SHA=<accepted merge on main> python3 -I -B tests/private-access-activation.py
"""
import hashlib
import importlib
import json
import os
from pathlib import Path
import py_compile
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
FIXTURE = os.environ.get("AW_ACCESS_FIXTURE")


def host(path):
    return path if FIXTURE is None else Path(FIXTURE) / path.relative_to("/")


def sandbox():
    return ["bwrap", "--unshare-all", "--uid", "0", "--gid", "0", "--die-with-parent",
            "--ro-bind", "/usr/bin", "/usr/bin", "--ro-bind", "/usr/lib", "/usr/lib",
            "--ro-bind", "/usr/lib64", "/usr/lib64", "--symlink", "usr/bin", "/bin", "--symlink", "usr/lib", "/lib",
            "--symlink", "usr/lib64", "/lib64", "--dev", "/dev", "--proc", "/proc", "--tmpfs", "/tmp",
            "--clearenv", "--setenv", "PATH", "/usr/bin"]


def digest(data):
    return hashlib.sha256(data).hexdigest()


def git(*args, env=None):
    return subprocess.check_output(["git", *args], cwd=REPO, env=env, text=True).strip()


def simulated_merge(main, revision, env):
    tree = git("merge-tree", "--write-tree", main, revision, env=env)
    return git("commit-tree", tree, "-p", main, "-p", revision, "-m", "bench", env=env)


def runbook_block(prefix, *, start=None, contains=""):
    document = (REPO / "docs/operations/PRIVATE_ACCESS.md").read_text()
    block, = [body for body in re.findall(r"^```bash\n(.*?)^```$", document, re.M | re.S)
              if body.startswith(prefix) and contains in body]
    return block if start is None else block[block.index(start):]


def snapshot(root):
    return {str(p.relative_to(root)): (digest(p.read_bytes()), p.stat().st_mode & 0o7777)
            for p in root.rglob("*") if p.is_file()}


@unittest.skipUnless(FIXTURE is not None or
                     (CODE / "admission.py").is_file() and POLICY.is_file(), "publisher not installed here")
class AccessActivation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="aw-access-activation-"))
        cls.addClassCleanup(shutil.rmtree, cls.tmp)
        merged = os.environ.get("AW_ACCESS_SHA")
        if merged and ("AW_ACCESS_MAIN" in os.environ or "AW_ACCESS_REVISION" in os.environ):
            raise ValueError("AW_ACCESS_SHA cannot be combined with AW_ACCESS_MAIN or AW_ACCESS_REVISION")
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
            cls.main = git("rev-parse", revision + "^1")
        else:
            # Simulated owner merge: first parent main, second the reviewed revision.
            cls.main = git("rev-parse", "--verify", os.environ.get("AW_ACCESS_MAIN", "origin/main") + "^{commit}")
            cls.sha = simulated_merge(cls.main, revision, cls.env)
        cls.revision = revision
        cls.tools = cls.tmp / "tools"
        cls.tools.mkdir()
        for name in ("stage-host.py", "rehearse-edge.py", "publisher.patch"):
            (cls.tools / name).write_bytes(subprocess.check_output(["git", "show", f"{revision}:{TOOLS}{name}"], cwd=REPO))
        # Private copy of every host input that stage-host reads.
        cls.root = cls.tmp / "root"
        shutil.copytree(host(CODE), cls.root / CODE.relative_to("/"), ignore=shutil.ignore_patterns("__pycache__", "toolchain"))
        for path in (POLICY, *(WEB / n for n in ("settings.py", "accounts.py", "manage", "nginx.conf")),
                     UNITS / "aw-private-auth.service"):
            target = cls.root / path.relative_to("/")
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(host(path), target)
        cls.before = snapshot(cls.root)
        cls.stage = cls.tmp / "stage"
        cls.result = subprocess.run([sys.executable, "-I", "-B", str(cls.tools / "stage-host.py"), cls.sha, str(cls.stage),
                                     "--root", str(cls.root)], env=cls.env, capture_output=True, text=True)

    def test_merge_preserves_divergent_main(self):
        # In direct SHA mode, branch from its first parent and merge the accepted SHA
        # only for this divergence probe. Staging still tests the exact supplied commit.
        main = self.main
        env = {**self.env, "GIT_INDEX_FILE": str(self.tmp / "main.index")}
        git("read-tree", main, env=env)
        marker = "main-only-activation-fixture"
        blob = git("rev-parse", main + ":ROADMAP.md")
        git("update-index", "--add", "--cacheinfo", f"100644,{blob},{marker}", env=env)
        advanced = git("commit-tree", git("write-tree", env=env), "-p", main, "-m", marker, env=env)
        merge = simulated_merge(advanced, self.revision, env)
        self.assertEqual(git("show", "-s", "--format=%P", merge, env=env), f"{advanced} {self.revision}")
        self.assertEqual(git("rev-parse", advanced + "^1", env=env), self.main)
        self.assertEqual(git("rev-parse", f"{merge}:{marker}", env=env), blob)

    def test_descendant_must_preserve_activation_tools(self):
        env = {**self.env, "GIT_INDEX_FILE": str(self.tmp / "descendant.index")}
        accepted = git("rev-parse", "875b34b0")
        git("read-tree", accepted, env=env)
        blob = git("rev-parse", f"{accepted}:{TOOLS}rehearse-edge.py")
        git("update-index", "--cacheinfo", f"100644,{blob},{TOOLS}stage-host.py", env=env)
        changed = git("commit-tree", git("write-tree", env=env), "-p", accepted, "-m", "changed tool", env=env)
        guards = runbook_block("set -euo pipefail\nSHA=", start="ACTIVATION=").split('test -z "', 1)[0]
        for sha, expected in ((accepted, 0), (changed, 1)):
            with self.subTest(sha=sha):
                result = subprocess.run(["bash", "-ec", guards], cwd=REPO, env={**env, "SHA": sha},
                                        capture_output=True, text=True)
                self.assertEqual(result.returncode, expected, result.stderr)
                if expected:
                    self.assertIn(TOOLS + "stage-host.py", result.stdout)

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

    def installed_admission(self, code):
        block = runbook_block("python3 -I -B ", contains='"$CODE" "$P" "$SHA"')
        env = {**self.env, "CODE": str(code), "P": str(self.root / POLICY.relative_to("/")), "SHA": self.sha}
        return subprocess.run(["bash", "-ec", block], cwd=REPO, env=env, text=True, capture_output=True)

    def test_installed_admission_ignores_local_bytecode(self):
        code = self.tmp / "cached"
        shutil.copytree(self.root / CODE.relative_to("/"), code)
        source = code / "admission.py"
        original = source.read_bytes()
        source.chmod(0o600)
        source.write_text("raise RuntimeError('stale bytecode')\n")
        py_compile.compile(str(source), doraise=True, invalidation_mode=py_compile.PycInvalidationMode.UNCHECKED_HASH)
        source.write_bytes(original)
        result = self.installed_admission(code)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Refus confirmé", result.stdout)

    def test_installed_admission_refuses_merge(self):
        result = self.installed_admission(self.root / CODE.relative_to("/"))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("Refus confirmé", result.stdout)

    def test_installed_admission_checks_dependencies(self):
        code = self.tmp / "altered"
        shutil.copytree(self.root / CODE.relative_to("/"), code)
        for name in ("decision_logicielle.py", *PATCHED):
            with self.subTest(name=name):
                path = code / name
                path.chmod(0o600)
                original = path.read_bytes()
                path.write_bytes(original + b"\n# drift\n")
                result = self.installed_admission(code)
                path.write_bytes(original)
                self.assertNotEqual(result.returncode, 0, result.stdout)
                self.assertIn(name, result.stderr)

    @unittest.skipUnless(FIXTURE is not None or
                         LIVE.is_file() and (WEB / "nginx.conf").is_file(), "no installed edge")
    def test_edge_rehearsal_with_staged_publisher(self):
        self.staged()
        member = self.tmp / "member.conf"
        member.write_bytes(self.blob("infra/private-web/nginx.conf"))
        command = [sys.executable, "-I", "-B", str(self.tools / "rehearse-edge.py"),
                   str(self.stage / CODE.relative_to("/")), str(member)]
        if FIXTURE is not None:
            command = [*sandbox(), "--ro-bind", str(host(Path("/opt"))), "/opt",
                       "--ro-bind", str(self.root / CODE.relative_to("/")), str(CODE),
                       "--ro-bind", str(self.tmp), str(self.tmp), *command]
        run = subprocess.run(command, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stdout + run.stderr)

    def test_register_pre_pointer_activation(self):
        root = self.tmp / "legacy-root"
        state = self.tmp / "legacy-state"
        state.mkdir()
        directory = root / "aw-publisher-backup-20261214T053248Z"
        directory.mkdir(mode=0o700, parents=True)
        old = {"sha": git("rev-parse", "f356b8dc"), "buildId": "YVl4400Cpkq2k2FTW9M92"}
        new = {"sha": git("rev-parse", "875b34b0"), "buildId": "yBuBmC6TdjFqH_AwCVrAU"}
        predecessor = directory / "predecesseur.json"
        predecessor.write_text(json.dumps({"sourceSha": old["sha"], "buildId": old["buildId"]}))
        receipt = state / "transaction-committed.json"
        receipt.write_text(json.dumps({"phase": "committed", "old": old, "new": new}))
        status = {"status": "PUBLISHED", "requestedSha": new["sha"], "buildId": new["buildId"],
                  "transaction": {"receipt": "/var/lib/aw-private-publish/" + receipt.name}}
        published = state / "status.json"
        published.write_text(json.dumps(status))
        # The two original manifests use different bases: relative to before/ and absolute host paths.
        previous = directory / "before" / WEB.relative_to("/") / "manage"
        previous.parent.mkdir(parents=True)
        previous.write_bytes(b"previous")
        (directory / "before.sha256").write_text(f"{digest(previous.read_bytes())}  .{WEB}/manage\n")
        (directory / "publisher").mkdir()
        module = directory / "publisher/admission.py"
        module.write_bytes(b"module")
        (directory / "policy.json").write_bytes(b"policy")
        (directory / "publisher.sha256").write_text(
            f"{digest(module.read_bytes())}  {CODE}/admission.py\n{digest(b'policy')}  {POLICY}\n")
        identity = directory / "identite.py"
        identity.write_text("# identité de la fenêtre\n")
        absent = directory / "absent"
        absent.write_text("/etc/aw-private-web/access.env\n")
        old_path = root / "aw-access-0220-20261213/B.txt"
        old_path.parent.mkdir()
        old_path.write_text("/root/" + directory.name + "\n")
        pointer = root / "aw-access-0220-B.txt"
        shell = [*sandbox(), "--bind", str(root), "/root", "--ro-bind", str(state), "/var/lib/aw-private-publish",
                 "bash", "-c"]
        resume = runbook_block("set -euo pipefail\nPOINTER=")
        self.assertNotEqual(subprocess.run([*shell, resume]).returncode, 0)
        status_command = 'autofind-release() { test "$1" = status; cat /var/lib/aw-private-publish/status.json; }\n'
        register = status_command + runbook_block("set -euo pipefail\numask 077\nB=")
        for file in (previous, module, receipt, predecessor, published, old_path):
            with self.subTest(damage=file.name):
                original = file.read_text()
                if file in (receipt, predecessor, published):
                    build = new["buildId"] if file == published else old["buildId"]
                    wrong = original.replace(build, "wrong-build")
                else:
                    wrong = "wrong"
                file.write_text(wrong)
                failed = subprocess.run([*shell, register], capture_output=True)
                self.assertNotEqual(failed.returncode, 0)
                self.assertFalse(pointer.exists())
                self.assertFalse((directory / "B.txt").exists())
                file.write_text(original)
        # The restore block needs both files after stopping the services.
        for file in (identity, absent):
            with self.subTest(missing=file.name):
                kept = file.read_bytes()
                file.unlink()
                self.assertNotEqual(subprocess.run([*shell, register], capture_output=True).returncode, 0)
                self.assertFalse(pointer.exists())
                self.assertFalse((directory / "B.txt").exists())
                file.write_bytes(kept)
        absent.write_text("")
        self.assertNotEqual(subprocess.run([*shell, register], capture_output=True).returncode, 0)
        self.assertFalse(pointer.exists())
        absent.write_text("/etc/aw-private-web/access.env\n")
        result = subprocess.run([*shell, register], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(pointer.samefile(directory / "B.txt"))
        self.assertEqual(pointer.read_text(), old_path.read_text())
        self.assertNotEqual(subprocess.run([*shell, register], capture_output=True).returncode, 0)
        subprocess.run([*shell, resume], check=True)
        directory = directory.rename(str(directory) + "-xCGHzCu4")
        pointer.write_text("/root/" + directory.name + "\n")
        subprocess.run([*shell, resume], check=True)
        pointer.unlink()
        shutil.copy2(directory / "B.txt", pointer)
        self.assertNotEqual(subprocess.run([*shell, resume], capture_output=True).returncode, 0)

    def test_install_and_rollback_restore_exact_digests(self):
        self.rehearse_rollback(publish=False)

    def test_rollback_after_successful_publication(self):
        self.rehearse_rollback(publish=True)

    def rehearse_rollback(self, *, publish):
        self.staged()
        work = Path(tempfile.mkdtemp(dir=self.tmp))
        target = work / "host"
        shutil.copytree(self.root, target)
        backup = work / "root"
        backup.mkdir(mode=0o700)
        state = work / "state"
        (state / "private").mkdir(parents=True)
        for name in ("operator.lock", "private/lock"):
            (state / name).touch()
        live = target / LIVE.relative_to("/")
        live.parent.mkdir(parents=True)
        record = {"sourceSha": self.main, "buildId": "previous-build"}
        live.write_text(json.dumps(record))
        # No inherited B, host state, systemd socket or network. UID 0 is local to the namespace.
        shell = [*sandbox(), "--ro-bind", str(self.stage), "/stage", "--bind", str(backup), "/root",
                 "--bind", str(state), "/var/lib/aw-private-publish"]
        for directory in (Path("/etc"), Path("/opt"), CODE):
            shell.extend(["--bind", str(target / directory.relative_to("/")), str(directory)])
        shell.extend(["bash", "-c"])
        # Exercise the actual inventory and installation loops, excluding all DB/service commands.
        script = "".join((
            "set -euo pipefail\n",
            runbook_block("set -euo pipefail\nSHA=", start="CODE="),
            runbook_block('cat > "$B/identite.py"'),
            runbook_block("# Prédécesseur construit", start="# Copie intégrale"),
            "F=/stage\n",
            runbook_block("AW_ACCESS_SHA=", start='(cd "$F"; find'),
            runbook_block("systemctl stop aw-private-edge", start="for f in /etc/"),
        ))
        if publish:
            candidate = {"sourceSha": self.sha, "buildId": "published-build"}
            (state / "candidate").write_text(json.dumps(candidate))
            probes = ("pass", "anonymousDenied", "parkingPreview", "sessionFavorite",
                      "memberAnalyser", "temporaryAccountRemoved")
            health = dict(sha=self.sha, buildId=candidate["buildId"], mode="live", status="CATALOG_ACCEPTED",
                          revocation=401, **dict.fromkeys(probes, True))
            receipt = dict(id="bench", status="PUBLISHED", requestedSha=self.sha, buildId=candidate["buildId"],
                           transaction={"health": health})
            (state / "receipt").write_text(json.dumps(receipt))
            # Swap the product, keep its predecessor and exercise the runbook's real receipt checks.
            script += f"""
SHA={self.sha}
runuser() {{
  test "$*" = "-u autoworld -- autofind-release publish $SHA"
  mv {LIVE} "$STATE/previous"
  cp "$STATE/candidate" {LIVE}
  mv "$STATE/receipt" "$STATE/status.json"
}}
autofind-release() {{ test "$1" = status; }}
""" + runbook_block("runuser -u autoworld -- autofind-release publish")
        else:
            script += "prepare() { return 73; }\nprepare\n"
        result = subprocess.run([*shell, script], text=True, capture_output=True)
        self.assertEqual(result.returncode, 0 if publish else 73, result.stderr)
        policy = json.loads((target / POLICY.relative_to("/")).read_bytes())
        self.assertEqual(policy["accessRuntimeRevision"]["sha"], self.sha)
        for name, value in policy["publisherDigests"].items():
            self.assertEqual(digest((target / CODE.relative_to("/") / name).read_bytes()), value, name)
        for path, value in policy["installedFileDigests"].items():
            if (target / path.lstrip("/")).is_file():
                self.assertEqual(digest((target / path.lstrip("/")).read_bytes()), value, path)

        installed = snapshot(target)
        pointer = backup / "aw-access-0220-B.txt"
        directory, = backup.glob("aw-publisher-backup-*")
        path = "/root/" + directory.name
        self.assertIn(path, result.stdout.splitlines())
        self.assertEqual(pointer.read_text(), path + "\n")
        self.assertEqual(pointer.stat().st_mode & 0o7777, 0o600)
        if publish:
            self.assertIn("bench published-build", result.stdout.splitlines())
            self.assertEqual(json.loads(live.read_bytes()), candidate)
            self.assertEqual(json.loads((state / "previous").read_bytes()), record)

        resume = runbook_block("set -euo pipefail\nPOINTER=")
        services = 'systemctl() { echo "$*" >> /root/services; }\n'
        standalone = services + runbook_block("", contains="verifier_predecesseur()")
        restore = resume + standalone
        pointer.chmod(0o644)
        self.assertNotEqual(subprocess.run([*shell, resume]).returncode, 0)
        pointer.chmod(0o600)
        if publish:
            # A separately pasted block must stop before systemctl, even without the resume shell's options.
            blocked = subprocess.run([*shell, f"B={path}\n" + standalone], capture_output=True)
            self.assertNotEqual(blocked.returncode, 0)
            self.assertFalse((backup / "services").exists())
            self.assertEqual(snapshot(target), installed)
            product = f"""
runuser() {{
  test "$*" = "-u autoworld -- autofind-release rollback"
  cmp /stage{POLICY} {POLICY}
  cmp /var/lib/aw-private-publish/candidate {LIVE}
  mv /var/lib/aw-private-publish/previous {LIVE}
}}
"""
            rollback = runbook_block("runuser -u autoworld -- autofind-release rollback")
            subprocess.run([*shell, resume + product + rollback], check=True)
            self.assertEqual(json.loads(live.read_bytes()), record)
            previous = snapshot(target)
            previous.pop(str(LIVE.relative_to("/")))
            installed.pop(str(LIVE.relative_to("/")))
            self.assertEqual(previous, installed)
        else:
            missing = subprocess.run([*shell, standalone], capture_output=True, text=True)
            self.assertNotEqual(missing.returncode, 0)
            self.assertIn("Relire le pointeur", missing.stderr)
            pointer.write_text(path + "-xCGHzCu4\n")
            stale = subprocess.run([*shell, f"B={path}\n" + standalone], capture_output=True)
            self.assertNotEqual(stale.returncode, 0)
            pointer.write_text(path + "\n")
            live.write_text(json.dumps({**record, "buildId": "wrong-build"}))
            self.assertNotEqual(subprocess.run([*shell, restore], capture_output=True).returncode, 0)
            live.write_text(json.dumps(record))
            self.assertEqual(snapshot(target), installed)
            lock = 'exec 7</var/lib/aw-private-publish/operator.lock; flock -x 7; bash -c "$1"'
            busy = subprocess.run([*shell, lock, "bench", f"B={path}\n" + standalone], capture_output=True)
            self.assertNotEqual(busy.returncode, 0)
            self.assertFalse((backup / "services").exists())
            self.assertEqual(snapshot(target), installed)
        subprocess.run([*shell, restore], check=True)
        self.assertEqual(json.loads(live.read_bytes()), record)
        live.unlink()
        self.assertEqual(snapshot(target), self.before)


if __name__ == "__main__":
    unittest.main(verbosity=2)
