"""Private PostgreSQL catalogue backups. Requires Linux, Docker and Python 3.11+."""
import argparse
import contextlib
import datetime as dt
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import stat
import subprocess as sp
import sys
import tempfile
import time

STAMP = "%Y%m%dT%H%M%SZ"
FILES = ("globals.sql", "autoworld.dump", "source-counts.txt")
PSQL = 'psql -XqAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER"'
COUNTS = """
SELECT json_build_array(table_schema, table_name,
 ((xpath('/row/n/text()', query_to_xml(
    format('SELECT count(*) AS n FROM %I.%I', table_schema, table_name),
    false, true, '')))[1]::text)::bigint)
FROM information_schema.tables
WHERE table_type = 'BASE TABLE' AND table_schema <> 'information_schema'
AND table_schema !~ '^pg_'
ORDER BY table_schema COLLATE "C", table_name COLLATE "C";
"""


def docker(*args, **kwargs):
    # Utility diagnostics can include SQL from globals.sql, including role hashes.
    return sp.run(["docker", *args], check=True, stderr=sp.DEVNULL,
                  stdout=kwargs.pop("stdout", sp.PIPE), **kwargs)


def pg(container, command):
    return ["exec", "-i", container, "sh", "-ec",
            'export PGPASSWORD="$POSTGRES_PASSWORD"; exec ' + command]


def entries(root):
    recognized = []
    for path in root.iterdir():
        if not re.fullmatch(r"[0-9]{8}T[0-9]{6}Z", path.name) or not stat.S_ISDIR(path.lstat().st_mode):
            continue
        try:
            stamp = dt.datetime.strptime(path.name, STAMP)
        except ValueError:
            continue
        recognized.append((stamp, path))
    return sorted(recognized, reverse=True)


def rotate(root):
    daily, weekly = {}, {}
    for stamp, path in entries(root):
        daily.setdefault(stamp.date(), path)
        weekly.setdefault(stamp.isocalendar()[:2], path)
    keep = set(list(daily.values())[:7] + list(weekly.values())[:4])
    for _, path in entries(root):
        if path not in keep:
            shutil.rmtree(path)


def metadata(path):
    with path.open("rb") as stream:
        return {"bytes": path.stat().st_size, "sha256": hashlib.file_digest(stream, "sha256").hexdigest()}


def rows(data):
    return [json.loads(line) for line in data.splitlines()]


def write_json(path, data):
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as out:
        json.dump(data, out, indent=2)
        out.write("\n")
    os.replace(out.name, path)


def backup(root, source):
    stamp = dt.datetime.now(dt.timezone.utc).strftime(STAMP)
    partial = root / (stamp + ".partial")
    partial.mkdir()
    try:
        with (partial / FILES[0]).open("xb") as out:
            docker(*pg(source, 'pg_dumpall --globals-only -U "$POSTGRES_USER"'), stdout=out)
        # Keep the exporting transaction open while pg_dump imports its snapshot.
        cmd = pg(source, PSQL + " -d autoworld")
        with sp.Popen(["docker", *cmd], stdin=sp.PIPE, stdout=sp.PIPE, stderr=sp.DEVNULL) as session:
            try:
                session.stdin.write(b"BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\nSELECT pg_export_snapshot();\n")
                session.stdin.flush()
                snapshot = session.stdout.readline().decode().strip()
                if not re.fullmatch(r"[0-9A-Fa-f-]+", snapshot):
                    raise ValueError("could not export database snapshot")
                with (partial / FILES[1]).open("xb") as out:
                    docker(*pg(source, 'pg_dump -U "$POSTGRES_USER" -d autoworld -Fc '
                               '--lock-wait-timeout=10s --snapshot=' + snapshot), stdout=out)
                counts, _ = session.communicate(("SET LOCAL lock_timeout='10s';\n" + COUNTS + "COMMIT;\n").encode())
                if session.returncode:
                    raise ValueError("source table counts failed")
            finally:
                if session.poll() is None:
                    session.stdin.close()
        (partial / FILES[2]).write_bytes(counts)
        files = {name: metadata(partial / name) for name in FILES}
        if not all(files[name]["bytes"] for name in FILES[:2]):
            raise ValueError("empty dump")
        write_json(partial / "receipt.json", {"utc": stamp, "files": files, "counts": rows(counts)})
        partial.rename(root / stamp)
    finally:
        if partial.exists():
            shutil.rmtree(partial)
    rotate(root)
    print("Backup complete", stamp)


def verify_label(root):
    return "tech.autofind.catalog-verify=" + hashlib.sha256(os.fsencode(root.resolve())).hexdigest()


def clear_orphans(root):
    label = verify_label(root)
    for cid in docker("ps", "-aq", "--no-trunc", "--filter", "label=" + label).stdout.decode().split():
        docker("rm", "-fv", cid)


def verify(root, source):
    backups = entries(root)
    if not backups:
        raise ValueError("no completed backup")
    path = backups[0][1]
    require_private(path)
    report = {"utc": dt.datetime.now(dt.timezone.utc).isoformat(), "ok": False}
    try:
        receipt = json.loads((path / "receipt.json").read_bytes())
        for name in FILES:
            if metadata(path / name) != receipt["files"][name]:
                raise ValueError("size or SHA-256 mismatch: " + name)
        expected = (path / FILES[2]).read_bytes()
        if rows(expected) != receipt["counts"]:
            raise ValueError("counts disagree with receipt")
        image = docker("inspect", "--type=container", "-f", "{{.Image}}", source).stdout.decode().strip()
        role = "verify_" + secrets.token_hex(12)
        cid = docker("run", "-d", "--network", "none", "--tmpfs", "/var/lib/postgresql/data",
                     "--label", verify_label(root), "-e", "POSTGRES_USER=" + role, "-e", "POSTGRES_PASSWORD", image,
                     env={**os.environ, "POSTGRES_PASSWORD": secrets.token_urlsafe(32)}).stdout.decode().strip()
        try:
            for _ in range(120):
                try:
                    docker("exec", cid, "pg_isready", "-qh", "127.0.0.1", "-U", role, "-d", "postgres")
                    break
                except sp.CalledProcessError:
                    time.sleep(1)
            else:
                raise ValueError("temporary PostgreSQL startup timed out")
            with (path / FILES[0]).open("rb") as globals_sql:
                docker(*pg(cid, PSQL + " -d postgres"), stdin=globals_sql)
            with (path / FILES[1]).open("rb") as archive:
                docker(*pg(cid, 'pg_restore --exit-on-error --create -U "$POSTGRES_USER" -d postgres'), stdin=archive)
            actual = docker(*pg(cid, PSQL + " -d autoworld"), input=COUNTS.encode()).stdout
            if expected != actual:
                raise ValueError("restored table counts differ from source")
        finally:
            docker("rm", "-fv", cid)
        report.update(ok=True, image=image)
    except Exception as error:
        report["error"] = str(error)
        raise
    finally:
        write_json(path / "verify.json", report)
    print("Restore verified", path.name)


def require_private(path):
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or stat.S_IMODE(info.st_mode) != 0o700 or info.st_uid != os.getuid():
        raise ValueError(f"{path} must be an owned directory with mode 0700")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["backup", "verify"])
    parser.add_argument("--root", type=Path, default=Path.home() / ".local/share/autofind-db-backups")
    parser.add_argument("--container", default="autofind-prod-postgres-1")
    args = parser.parse_args()
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", args.container):
        parser.error("invalid container name")
    os.umask(0o077)
    args.root.mkdir(parents=True, exist_ok=True)
    require_private(args.root)
    with contextlib.ExitStack() as stack:
        fd = os.open(args.root, os.O_DIRECTORY | os.O_NOFOLLOW)
        stack.callback(os.close, fd)
        fcntl.flock(fd, fcntl.LOCK_EX)
        clear_orphans(args.root)
        (backup if args.command == "backup" else verify)(args.root, args.container)


if __name__ == "__main__":
    try:
        main()
    except Exception as failure:
        sys.exit(f"catalog backup: {failure}")
