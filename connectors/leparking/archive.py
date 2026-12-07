"""Private content-addressed response bodies and immutable capture receipts."""

import gzip
import hashlib
import json
import os
import re
import tempfile
import time
import zlib
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4


def now():
    return datetime.now(UTC).isoformat()


def archive_root(path):
    path = Path(path).absolute()
    if (
        any((p / ".git").exists() for p in (path, *path.parents))
        or path != path.resolve()
    ):
        raise ValueError("private_directory_outside_git_required")
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    if path.stat().st_uid != os.getuid() or path.stat().st_mode & 0o077:
        raise ValueError("private_directory_required")
    return path


def atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as out:
        try:
            out.write(data)
            out.flush()
            os.fsync(out.fileno())
            os.replace(out.name, path)
        finally:
            Path(out.name).unlink(missing_ok=True)


def capture(
    root,
    run,
    body,
    url,
    status,
    remaining,
    via_form=False,
    transport_error=None,
    observed_at=None,
):
    digest = hashlib.sha256(body).hexdigest()
    blob = root / (digest + ".gz")
    if blob.exists():
        blob.touch()
    else:
        atomic(blob, gzip.compress(body, mtime=0))
    record = {
        "id": str(uuid4()),
        "run_id": run,
        "sha256": digest,
        "url": url,
        "request_url": "https://www.leparking.fr/" if via_form else url,
        "method": "POST" if via_form else "GET",
        "http_status": status,
        "observed_at": observed_at or now(),
        "remaining": remaining,
    }
    if transport_error:
        record["transport_error"] = transport_error
    atomic(root / (record["id"] + ".json"), json.dumps(record).encode())
    return record


def read_body(root, digest, captured=None):
    if not re.fullmatch("[a-f0-9]{64}", digest):
        raise ValueError("invalid_digest")
    path = root / (digest + ".gz")
    if captured is not None and not path.exists():
        path = root / captured.astimezone(UTC).strftime("sweep-%Y%m%d%H") / path.name
    compressed = path.read_bytes()
    try:
        body = gzip.decompress(compressed)
    except (OSError, EOFError, zlib.error) as exc:
        raise ValueError("archive_integrity") from exc
    if hashlib.sha256(body).hexdigest() != digest:
        raise ValueError("archive_integrity")
    return body


def prune(root, days):
    cutoff = time.time() - days * 86400
    retained = set()
    for path in root.glob("*.json"):
        if (
            re.fullmatch(r"[a-f0-9-]{36}\.json", path.name)
            and path.stat().st_mtime < cutoff
        ):
            path.unlink()
        else:
            retained.add(json.loads(path.read_bytes())["sha256"])
    for path in root.glob("*.gz"):
        if (
            re.fullmatch(r"[a-f0-9]{64}", path.stem)
            and path.stem not in retained
            and path.stat().st_mtime < cutoff
        ):
            path.unlink()
