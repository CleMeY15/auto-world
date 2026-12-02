"""Offline aggregate coverage of admitted identities in TASK-0211 capture receipts."""

import argparse
import json
from dataclasses import fields
from html import unescape
from pathlib import Path

import archive
from parser import Listing, parse


def coverage(root):
    latest = {}
    seen: dict[str, set[str]] = {}
    anomalies = 0
    receipts = sorted(
        (json.loads(p.read_bytes()) for p in root.glob("*.json")),
        key=lambda r: (r["observed_at"], r["id"]),
    )
    for r in receipts:
        if r["http_status"] != 200:
            continue
        ids = seen.setdefault(r["run_id"], set())
        try:
            rows, _, _ = parse(archive.read_body(root, r["sha256"]), r["url"])
        except ValueError as exc:
            if str(exc) != "repeated_page":
                raise
            continue
        for row in [x for x in rows if x.source_listing_id not in ids][
            : r["remaining"]
        ]:
            ids.add(row.source_listing_id)
            latest[row.source_listing_id] = row
            anomalies += row.anomalies or 0
    return {
        "distinct": len(latest),
        "anomalies": anomalies,
        "residual_html_fields": sum(
            isinstance(value, str) and unescape(value) != value
            for row in latest.values()
            for value in vars(row).values()
        ),
        "non_null": {
            f.name: sum(getattr(row, f.name) is not None for row in latest.values())
            for f in fields(Listing)
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    print(json.dumps(coverage(parser.parse_args().archive)))
