"""Produce a full-source review inventory before building the private catalogue."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tarfile
import tempfile


def git(repository, *args, stdout=subprocess.PIPE, objects=None):
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL=os.devnull, GIT_ATTR_NOSYSTEM="1",
               GIT_NO_LAZY_FETCH="1", GIT_ALLOW_PROTOCOL="")
    if objects is not None:
        env["GIT_OBJECT_DIRECTORY"] = objects
    return subprocess.run(
        ["git", "--no-replace-objects", "-c", "core.attributesFile=" + os.devnull, "-C", repository, *args],
        check=True, stdout=stdout, env=env,
    ).stdout


def git_tree(repository, commit, oid_length):
    if not re.fullmatch(r"[0-9a-f]{%d}" % oid_length, commit):
        raise ValueError("un identifiant de commit complet est requis")
    if git(repository, "cat-file", "-t", commit).strip() != b"commit":
        raise ValueError("la révision doit désigner directement un commit")
    tree = git(repository, "rev-parse", commit + "^{tree}").decode().strip()
    files = {}
    directories = {}
    for row in git(repository, "ls-tree", "-r", "-t", "-z", tree).split(b"\0"):
        if row:
            metadata, name = row.split(b"\t", 1)
            mode, kind, oid = metadata.decode("ascii").split()
            path = os.fsdecode(name)
            if kind == "tree":
                directories[path] = {"mode": mode, "oid": oid}
            else:
                files[path] = {"mode": mode, "oid": oid}
    return tree, files, directories


def verify_export(export, files, directories, algorithm):
    seen = set()
    with tarfile.open(fileobj=export, mode="r:") as archive:
        for member in archive:
            name = member.name
            if name in seen:
                raise ValueError(f"entrée répétée {name!r}")
            seen.add(name)
            if member.isdir() and name in directories:
                continue
            entry = files.get(name)
            if entry is None:
                raise ValueError(f"entrée inattendue {name!r}")
            if member.issym():
                mode = "120000"
                target = os.fsencode(member.linkname)
                digest = hashlib.new(algorithm, b"blob %d\0" % len(target) + target)
            elif member.isreg():
                mode = "100755" if member.mode & stat.S_IXUSR else "100644"
                digest = hashlib.new(algorithm, b"blob %d\0" % member.size)
                with archive.extractfile(member) as contents:
                    for chunk in iter(lambda: contents.read(1024 * 1024), b""):
                        digest.update(chunk)
            else:
                raise ValueError(f"type TAR incompatible pour {name!r}")
            if (mode, digest.hexdigest()) != (entry["mode"], entry["oid"]):
                raise ValueError(f"type, mode ou contenu différent de Git pour {name!r}")
    missing = (directories.keys() | files.keys()) - seen
    if missing:
        raise ValueError(f"entrée absente de l’archive : {min(missing)!r}")


def verify(repository, base, revision, archive_path):
    algorithm = git(repository, "rev-parse", "--show-object-format").decode().strip()
    if algorithm not in {"sha1", "sha256"}:
        raise ValueError("format Git inconnu")
    length = hashlib.new(algorithm).digest_size * 2
    base_tree, previous, previous_dirs = git_tree(repository, base, length)
    source_tree, files, directories = git_tree(repository, revision, length)
    if any(entry["mode"] == "160000" for entry in files.values()):
        raise ValueError("le contenu d’un sous-module est absent de l’archive Git")
    # Parse only Git's own reference export. The supplied TAR is never extracted or interpreted.
    # A fresh bare repository shares only the trusted object store. Exporting must not invoke
    # smudge drivers from the mirror config or apply its unversioned info/attributes.
    objects = os.fsdecode(git(repository, "rev-parse", "--path-format=absolute", "--git-path", "objects").removesuffix(b"\n"))
    with tempfile.TemporaryDirectory() as isolated, tempfile.TemporaryFile() as reference:
        git(isolated, "init", "--bare", "--quiet", "--template=", "--object-format=" + algorithm)
        git(isolated, "-c", "tar.umask=0002", "archive", "--format=tar", revision,
            stdout=reference, objects=objects)
        size = reference.tell()
        reference.seek(0)
        digest = hashlib.file_digest(reference, "sha256").hexdigest()
        with os.fdopen(os.open(archive_path, os.O_RDONLY | os.O_NONBLOCK), "rb") as actual:
            info = os.fstat(actual.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_size != size:
                raise ValueError("taille ou type incompatible avec le TAR Git de référence")
            if hashlib.file_digest(actual, "sha256").hexdigest() != digest:
                raise ValueError("l’archive fournie diffère du TAR Git de référence")
        reference.seek(0)
        verify_export(reference, files, directories, algorithm)
    # Ordinary path deltas consist of leaves. An explicit empty subtree is also a leaf.
    empty = hashlib.new(algorithm, b"tree 0\0").hexdigest()
    previous = previous | {k: v for k, v in previous_dirs.items() if v["oid"] == empty}
    current = files | {k: v for k, v in directories.items() if v["oid"] == empty}
    changes = [
        {"path": path, "before": previous.get(path), "after": current.get(path)}
        for path in sorted(previous.keys() | current.keys()) if previous.get(path) != current.get(path)
    ]
    return {
        "base": {"commit": base, "tree": base_tree}, "revision": {"commit": revision, "tree": source_tree},
        "archiveSha256": digest, "fileCount": len(files), "changes": changes,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository", type=Path, required=True)
    parser.add_argument("--base", required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--archive", type=Path, required=True)
    args = parser.parse_args()
    try:
        report = verify(args.repository, args.base, args.revision, args.archive)
    except (OSError, ValueError, subprocess.CalledProcessError, tarfile.TarError) as exc:
        parser.exit(1, f"Échec de la vérification des sources : {exc}\n")
    json.dump(report, sys.stdout, ensure_ascii=True, indent=2)
    print()


if __name__ == "__main__":
    main()
