"""Generate the root pilot's proposed files and policy in a NEW staging directory.

Read-only toward the host. `--root` reads a private copy of the installed tree
instead of `/`, for unprivileged rehearsal; the logical paths stay unchanged.
"""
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
parser.add_argument("--root", type=Path, default=Path("/"))
args = parser.parse_args()
if not re.fullmatch(r"[a-f0-9]{40}", args.sha):
    parser.error("SHA Git complet requis")
host = args.root.resolve(strict=True)


def git(*args):
    return subprocess.check_output(["git", *args])


def fingerprint(data):
    return hashlib.sha256(data).hexdigest()


def read(path):
    return (host / path.relative_to("/")).read_bytes()


def present(path):
    real = host / path.relative_to("/")
    return real.exists() or real.is_symlink()


def mode(path):
    return (host / path.relative_to("/")).stat().st_mode & 0o777


# Publisher installed on 8 December 2026 at 18:15 UTC (PR 402, member analyser).
POLICY_BEFORE = "cf217367fe41c6af0f11739a122f34a782437228baa694bcecd4f32372c7e387"
PUBLISHER = {
    # name: (installed bytes, bytes after publisher.patch)
    "catalog_edge.py": ("5160d6e8a984d7433ea2ef738b422975efab1da6e2d9683918381b51c5f61608",
                        "8dce529a17b2eacf356a66cf913af016dd59836e0f96d68c50d4e107238c5e0f"),
    "catalog_stack.py": ("6a8dee579de59868fa075783c0d05fad200c6836f0159d9e8b2daa055a50acb5",
                         "a1373e89959bc3045f40e2fd6ec99a2a0e3f4cba0df35d7f8be39080966d153f"),
    "stage.py": ("de4fdbfaccd37d87b287f4d246d22220c73b8bad3d4b5c1c980c8555451e157d",
                 "5a8cca2a2c564d9dabb179c4e0e7947c9f85b1fc1dbd1fa9ba2ab3180a50e24c"),
    "admission.py": ("1d93b2d23720b62f9d4e3b1c747a39b41079e8e2c05138c1cc809f985ce5a7d8",
                     "d01db3cdc06435c63855abafb5f6dad1f0290341b302d4d6fee150816d2ba1f0"),
    "catalog_functional.py": ("aa7e6f9e10474ef19e2141a2feb130f0fb073e49b624bd7aa9147c049948513c",
                              "f6f04012fa0fc922a02dd600822a5ac7b987a7bc5713bcaf1962bd72a925aac2"),
}
# Identities that the patched catalog_edge.py and catalog_functional.py recognize.
MEMBER_TEMPLATE = "23e949be2b91365f6727f37c36cd08bb72e0d8e3b1f9a000f4589e8b7e8a930b"
ACCESS_GATEWAY = ("bce1f2d71b4a78e941ea43ffd5db4179c773ad77",
                  "cdc12e14f5fdd4aaa80467c63bf0645152501d866c123aef828bbceee198007f")

policy_path = Path("/etc/aw-private-publish/policy.json")
code = Path("/usr/local/libexec/aw-private-publish")
web = Path("/opt/aw-private-web")
units = Path("/etc/systemd/system")
policy_bytes = read(policy_path)
if fingerprint(policy_bytes) != POLICY_BEFORE:
    raise ValueError("Politique du publisher à requalifier")
policy = json.loads(policy_bytes)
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
        if fingerprint(read(path)) != pins[str(path)]:
            raise ValueError(f"Le fichier protégé a changé : {path}")
    elif present(path):
        raise ValueError(f"Destination déjà présente : {path}")
    pins[str(path)] = fingerprint(data)
    out = staged(path)
    out.write_bytes(data)
    out.chmod(mode)


def blob(rel):
    return git("show", args.sha + ":" + source + rel)


if fingerprint(blob("nginx.conf")) != MEMBER_TEMPLATE:
    raise ValueError("Modèle nginx du SHA différent du modèle membre reconnu")
if (git("rev-parse", args.sha + ":" + source + "gateway.py").decode().strip(),
        fingerprint(blob("gateway.py"))) != ACCESS_GATEWAY:
    raise ValueError("Passerelle du SHA différente du contrat member-analyser reconnu")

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
if baseline != read(auth):
    raise ValueError("Le fragment de l’autorité diffère de la version examinée")
put(auth, baseline + b"\n[Service]\nEnvironmentFile=-/etc/aw-private-web/access.env\n"
    b"EnvironmentFile=-/etc/aw-private-web/access-retention.env\n", 0o644)
if fingerprint(read(web / "nginx.conf")) != pins[str(web / "nginx.conf")]:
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
for name, (before, _) in PUBLISHER.items():
    path = code / name
    if fingerprint(read(path)) != before or policy["publisherDigests"][name] != before:
        raise ValueError(f"Version du publisher à requalifier : {name}")
    staged(path).write_bytes(read(path))
patch = git("show", args.sha + ":docs/operations/private-access/publisher.patch")
applied = subprocess.run(["patch", "--batch", "--forward", "--fuzz=0", "-p1"], input=patch,
                         cwd=staged(code / "stage.py").parent, capture_output=True, check=True)
if re.search(rb"offset|fuzz|reject", applied.stdout + applied.stderr, re.IGNORECASE):
    raise ValueError("Le diff du publisher ne s’applique pas exactement")
for name, (_, after) in PUBLISHER.items():
    out = staged(code / name)
    compile(out.read_bytes(), name, "exec")
    if fingerprint(out.read_bytes()) != after:
        raise ValueError(f"Publisher préparé inattendu : {name}")
    policy["publisherDigests"][name] = after
    out.chmod(mode(code / name))
# The qualification stack copies and compares every installed authority file.
for name in ("stage.py", "catalog_stack.py"):
    listed = re.findall(rb"(?m)^ +'((?:access_requests|templates)/[^']+)',$", staged(code / name).read_bytes())
    if sorted(p.decode() for p in listed) != sorted(fixed):
        raise ValueError(f"Inventaire d’accès incomplet dans {name}")
out = staged(policy_path)
out.write_text(json.dumps(policy, indent=2, sort_keys=True) + "\n")
out.chmod(mode(policy_path))
