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
import signal
import stat
import subprocess as sp
import sys
import tempfile
import time

STAMP = "%Y%m%dT%H%M%SZ"
FILES = ("globals.sql", "autoworld.dump", "source-counts.txt")
VERIFY_MEMORY = "1g"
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


def docker(*args, sensitive=False, **kwargs):
    try:
        return sp.run(["docker", *args], check=True, stderr=sp.DEVNULL if sensitive else sp.PIPE,
                      stdout=kwargs.pop("stdout", sp.PIPE), **kwargs)
    except sp.CalledProcessError as error:
        if error.stderr:
            lines = error.stderr.decode(errors="replace").splitlines()
            # COPY context may include multiline listing values.
            for index, line in enumerate(lines):
                if line.lstrip().startswith("CONTEXT:"):
                    lines = lines[:index]
                    break
            print("\n".join(lines[-20:]), file=sys.stderr)
        raise


@contextlib.contextmanager
def defer_term():
    previous = signal.pthread_sigmask(signal.SIG_BLOCK, {signal.SIGTERM})
    try:
        yield
    finally:
        signal.pthread_sigmask(signal.SIG_SETMASK, previous)


def require_space(directory, required):
    free = shutil.disk_usage(directory).free
    if free < required:
        raise ValueError(f"{directory}: {free} bytes free, {required} required")


def pg(container, command, app=None):
    return ["exec", "-i", *(["-e", "PGAPPNAME=" + app] if app else []), container, "sh", "-ec",
            'export PGPASSWORD="$POSTGRES_PASSWORD"; exec ' + command]


def entries(root):
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
    recognized = []
    for path in root.iterdir():
        if not re.fullmatch(r"[0-9]{8}T[0-9]{6}Z", path.name) or not stat.S_ISDIR(path.lstat().st_mode):
            continue
        try:
            stamp = dt.datetime.strptime(path.name, STAMP)
        except ValueError:
            continue
        if stamp > now or not (path / "receipt.json").is_file():
            print("Ignoring future or unreceipted directory", path.name, file=sys.stderr)
            continue
        recognized.append((stamp, path))
    return sorted(recognized, reverse=True)


def rotate(root):
    daily, weekly = {}, {}
    completed = entries(root)
    for stamp, path in completed:
        daily.setdefault(stamp.date(), path)
        weekly.setdefault(stamp.isocalendar()[:2], path)
    keep = set(list(daily.values())[:7] + list(weekly.values())[:4])
    for _, path in completed:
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
    for path in root.iterdir():
        if re.fullmatch(r"[0-9]{8}T[0-9]{6}Z\.partial", path.name) and stat.S_ISDIR(path.lstat().st_mode):
            shutil.rmtree(path)
    latest = entries(root)
    last_size = (latest[0][1] / FILES[1]).stat().st_size if latest else 0
    require_space(root, max(10 * 1024**3, 3 * last_size))
    stamp = dt.datetime.now(dt.timezone.utc).strftime(STAMP)
    partial = root / (stamp + ".partial")
    app = "autofind-catalog-backup-" + secrets.token_hex(16)
    partial.mkdir()
    try:
        with (partial / FILES[0]).open("xb") as out:
            docker(*pg(source, 'pg_dumpall --globals-only -U "$POSTGRES_USER"', app), stdout=out)
        # Keep the exporting transaction open while pg_dump imports its snapshot.
        cmd = pg(source, PSQL + " -d autoworld", app)
        with sp.Popen(["docker", *cmd], stdin=sp.PIPE, stdout=sp.PIPE) as session:
            try:
                session.stdin.write(b"BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;\nSELECT pg_export_snapshot();\n")
                session.stdin.flush()
                snapshot = session.stdout.readline().decode().strip()
                if not re.fullmatch(r"[0-9A-Fa-f-]+", snapshot):
                    raise ValueError("could not export database snapshot")
                with (partial / FILES[1]).open("xb") as out:
                    docker(*pg(source, 'pg_dump -U "$POSTGRES_USER" -d autoworld -Fc '
                               '--lock-wait-timeout=10s --snapshot=' + snapshot, app), stdout=out)
                query = "SET LOCAL lock_timeout='10s';\nSELECT pg_database_size('autoworld');\n" + COUNTS
                output, _ = session.communicate((query + "COMMIT;\n").encode())
                if session.returncode:
                    raise ValueError("source table counts failed")
            finally:
                if session.poll() is None:
                    session.kill()
        size, counts = output.split(b"\n", 1)
        (partial / FILES[2]).write_bytes(counts)
        files = {name: metadata(partial / name) for name in FILES}
        if not all(files[name]["bytes"] for name in FILES[:2]):
            raise ValueError("empty dump")
        write_json(partial / "receipt.json", {"utc": stamp, "database_size_bytes": int(size), "files": files, "counts": rows(counts)})
        partial.rename(root / stamp)
    finally:
        with defer_term():
            clients = f" FROM pg_stat_activity WHERE application_name = '{app}';\n"
            cmd = pg(source, PSQL + " -d postgres")
            try:
                docker(*cmd, input=("SELECT pg_terminate_backend(pid, 10000)" + clients).encode())
            except (OSError, sp.SubprocessError) as error:
                print("Warning: backup connection termination failed:", error, file=sys.stderr)
            remaining = 0
            try:
                result = docker(*cmd, input=("SELECT count(*)" + clients).encode())
                remaining = int(result.stdout)
            except (OSError, sp.SubprocessError, ValueError) as error:
                print("Warning: could not check remaining backup connections:", error, file=sys.stderr)
            if remaining:
                print(f"Warning: {remaining} backup connections remain for {app}", file=sys.stderr)
            try:
                if partial.exists():
                    shutil.rmtree(partial)
            except OSError as error:
                print("Warning: could not remove partial backup:", error, file=sys.stderr)
    rotate(root)
    if remaining:
        raise ValueError(f"{remaining} backup connections remain for {app}")
    print("Backup complete", stamp)


def verify_label(root):
    return "tech.autofind.catalog-verify=" + hashlib.sha256(os.fsencode(root.resolve())).hexdigest()


def clear_orphans(root):
    label = verify_label(root)
    for cid in docker("ps", "-aq", "--no-trunc", "--filter", "label=" + label).stdout.decode().split():
        docker("rm", "-fv", cid)
    for volume in docker("volume", "ls", "-q", "--filter", "label=" + label).stdout.decode().split():
        docker("volume", "rm", volume)


def verify(root, source):
    backups = entries(root)
    if not backups:
        raise ValueError("no completed backup")
    path = backups[0][1]
    require_private(path)
    report = {"utc": dt.datetime.now(dt.timezone.utc).isoformat(), "ok": False}
    try:
        (path / "verify.json").unlink(missing_ok=True)
        clear_orphans(root)
        docker_root = docker("info", "--format", "{{.DockerRootDir}}").stdout.decode().strip()
        receipt = json.loads((path / "receipt.json").read_bytes())
        if "database_size_bytes" in receipt:
            size = receipt["database_size_bytes"]
            if type(size) is not int or size <= 0:
                raise ValueError("invalid database size in receipt")
            reserve = (3 * size + 1) // 2
        else:
            reserve = 6 * (path / FILES[1]).stat().st_size
        require_space(docker_root or "/var/lib/docker", 10 * 1024**3 + reserve)
        for name in FILES:
            if metadata(path / name) != receipt["files"][name]:
                raise ValueError("size or SHA-256 mismatch: " + name)
        expected = (path / FILES[2]).read_bytes()
        if rows(expected) != receipt["counts"]:
            raise ValueError("counts disagree with receipt")
        image = docker("inspect", "--type=container", "-f", "{{.Image}}", source).stdout.decode().strip()
        role = "verify_" + secrets.token_hex(12)
        # Defer TERM until the daemon has finished allocating both resources.
        # Cleanup also discovers them by exact label after an interrupted allocation.
        cid = None
        try:
            with defer_term():
                volume = docker("volume", "create", "--label", verify_label(root)).stdout.decode().strip()
                cid = docker("run", "-d", "--network", "none", "--memory", VERIFY_MEMORY, "--memory-swap", VERIFY_MEMORY,
                             "--cpus", "2", "--oom-score-adj", "1000",
                             "--mount", f"type=volume,src={volume},dst=/var/lib/postgresql/data",
                             "--label", verify_label(root), "-e", "POSTGRES_USER=" + role,
                             "-e", "POSTGRES_PASSWORD", image,
                             env={**os.environ, "POSTGRES_PASSWORD": secrets.token_urlsafe(32)}).stdout.decode().strip()
            for _ in range(120):
                try:
                    docker("exec", cid, "pg_isready", "-qh", "127.0.0.1", "-U", role, "-d", "postgres")
                    break
                except sp.CalledProcessError:
                    if docker("inspect", "-f", "{{.State.Running}}", cid).stdout.strip() == b"false":
                        raise ValueError("temporary PostgreSQL stopped during startup")
                    time.sleep(1)
            else:
                raise ValueError("temporary PostgreSQL startup timed out")
            with (path / FILES[0]).open("rb") as globals_sql:
                docker(*pg(cid, PSQL + " -d postgres"), stdin=globals_sql, sensitive=True)
            with (path / FILES[1]).open("rb") as archive:
                docker(*pg(cid, 'pg_restore --exit-on-error --create -U "$POSTGRES_USER" -d postgres'), stdin=archive)
            actual = docker(*pg(cid, PSQL + " -d autoworld"), input=COUNTS.encode()).stdout
            if expected != actual:
                raise ValueError("restored table counts differ from source")
        finally:
            with defer_term():
                try:
                    if cid:
                        report["oom_killed"] = docker("inspect", "-f", "{{.State.OOMKilled}}", cid).stdout.strip() == b"true"
                        if report["oom_killed"]:
                            print("Temporary PostgreSQL OOMKilled", file=sys.stderr)
                            raise ValueError("temporary PostgreSQL OOMKilled")
                finally:
                    clear_orphans(root)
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
    signal.signal(signal.SIGTERM, lambda signum, frame: sys.exit(128 + signum))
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
        if args.command == "backup":
            clear_orphans(args.root)
        (backup if args.command == "backup" else verify)(args.root, args.container)


if __name__ == "__main__":
    try:
        main()
    except Exception as failure:
        sys.exit(f"catalog backup: {failure}")
