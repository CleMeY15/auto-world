"""Generate the root pilot's proposed files and policy in a NEW staging directory."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("sha")
parser.add_argument("destination", type=Path)
args = parser.parse_args()
if not re.fullmatch(r"[a-f0-9]{40}", args.sha):
    parser.error("SHA Git complet requis")


def git(*args):
    return subprocess.check_output(["git", *args])


def fingerprint(data):
    return hashlib.sha256(data).hexdigest()


policy_path = Path("/etc/aw-private-publish/policy.json")
code = Path("/usr/local/libexec/aw-private-publish")
web = Path("/opt/aw-private-web")
units = Path("/etc/systemd/system")
policy = json.loads(policy_path.read_bytes())
pins = policy["installedFileDigests"]
stage = args.destination.resolve()
stage.mkdir(mode=0o700, exist_ok=False)
source = "infra/private-web/"


def staged(path):
    out = stage / path.relative_to("/")
    out.parent.mkdir(parents=True, exist_ok=True)
    return out


def put(path, data, mode):
    if str(path) in pins:
        if fingerprint(path.read_bytes()) != pins[str(path)]:
            raise ValueError(f"Le fichier protégé a changé : {path}")
    elif path.exists() or path.is_symlink():
        raise ValueError(f"Destination déjà présente : {path}")
    pins[str(path)] = fingerprint(data)
    out = staged(path)
    out.write_bytes(data)
    out.chmod(mode)


def blob(rel):
    return git("show", args.sha + ":" + source + rel)


extras = git("ls-tree", "-r", "--name-only", args.sha, "--", source + "access_requests").decode().splitlines()
if not extras or any(not re.fullmatch(r"infra/private-web/access_requests/(?:[a-z_]+/)*[a-z0-9_]+\.py", p)
                     for p in extras):
    raise ValueError("Inventaire Django inattendu")
fixed = [p.removeprefix(source) for p in extras]
fixed += ["templates/" + name + ".html" for name in
          ("access_base", "access_status", "administration", "confirm", "recent", "request")]
for rel in [*fixed, "settings.py", "accounts.py", "manage"]:
    put(web / rel, blob(rel), 0o755 if rel == "manage" else 0o644)

for worker in ("mail", "purge"):
    for kind in ("service", "timer"):
        rel = f"aw-private-access-{worker}.{kind}"
        put(units / rel, blob(rel), 0o644)

auth = units / "aw-private-auth.service"
baseline = blob(auth.name)
if baseline != auth.read_bytes():
    raise ValueError("Le fragment de l’autorité diffère de la version examinée")
put(auth, baseline + b"\n[Service]\nEnvironmentFile=-/etc/aw-private-web/access.env\n"
    b"EnvironmentFile=-/etc/aw-private-web/access-retention.env\n", 0o644)
if fingerprint((web / "nginx.conf").read_bytes()) != pins[str(web / "nginx.conf")]:
    raise ValueError("Modèle nginx installé inattendu")

# Limit the owner-approved host change to the actual PR delta and reviewed files.
paths = git("diff", "--no-renames", "--name-only", args.sha + "^1", args.sha, "--", source).decode().splitlines()
allowed = set(fixed) | {"settings.py", "accounts.py", "manage", "gateway.py", "nginx.conf", "templates/access.html",
    "templates/launch.html", "test/access.py", "test/access_upgrade.py", "test/stack.py", "test/recette_edge.py",
    "test/access-browser.cjs", "test/mail_probe.py"}
allowed.update(f"aw-private-access-{w}.{k}" for w in ("mail", "purge") for k in ("service", "timer"))
if source + "nginx.conf" not in paths or set(paths) - {source + p for p in allowed}:
    raise ValueError("La différence avec le premier parent ne correspond pas au lot examiné")
if "accessRuntimeRevision" in policy:
    raise ValueError("Une révision d’accès a déjà été configurée")
policy["accessRuntimeRevision"] = {"sha": args.sha, "paths": paths}
original = {
    "catalog_functional.py": "a989a182b966ad215d5a03f28f2e52327f6a649c3e3489a63b9a8beb853556e2",
    "admission.py": "6038c0af3b08f5c47475fd9f98d061b7266a4802399936e4c3ff5c0e29494d03",
    "catalog_edge.py": "e26388f9dd7eb8272a4075ffbcd7eccc9b0f2f5e75eb1193dc57f8ab63c58dad",
    "catalog_stack.py": "6a8dee579de59868fa075783c0d05fad200c6836f0159d9e8b2daa055a50acb5",
    "stage.py": "de4fdbfaccd37d87b287f4d246d22220c73b8bad3d4b5c1c980c8555451e157d",
}
for name, expected in original.items():
    path = code / name
    if fingerprint(path.read_bytes()) != expected or policy["publisherDigests"][name] != expected:
        raise ValueError(f"Version du publisher à requalifier : {name}")
    shutil.copyfile(path, staged(path))
patch = git("show", args.sha + ":docs/operations/private-access/publisher.patch")
subprocess.run(["patch", "--batch", "--fuzz=0", "-p1"], input=patch, cwd=staged(code / "stage.py").parent, check=True)
for name in original:
    out = staged(code / name)
    compile(out.read_bytes(), name, "exec")
    policy["publisherDigests"][name] = fingerprint(out.read_bytes())
    out.chmod((code / name).stat().st_mode & 0o777)
out = staged(policy_path)
out.write_text(json.dumps(policy, indent=2, sort_keys=True) + "\n")
out.chmod(policy_path.stat().st_mode & 0o777)
