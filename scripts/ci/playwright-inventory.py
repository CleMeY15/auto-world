"""Print a comparable inventory from an unpacked web-foundation-evidence artifact."""

import base64
import io
import json
import re
import sys
import zipfile
from pathlib import Path


def inventory(root):
    report_dir = root / "playwright-report"
    html = (report_dir / "index.html").read_bytes()
    match = re.search(rb'id="playwrightReportBase64">data:application/zip;base64,([^<]+)', html)
    if not match:
        raise ValueError("missing embedded Playwright report")

    tests = []
    seen = set()
    with zipfile.ZipFile(io.BytesIO(base64.b64decode(match[1], validate=True))) as archive:
        summary = json.loads(archive.read("report.json"))
        for file in summary["files"]:
            detail = json.loads(archive.read(file["fileId"] + ".json"))
            for test in detail["tests"]:
                key = (test["projectName"], test["testId"])
                if key in seen:
                    raise ValueError(f"duplicate project/test: {key}")
                seen.add(key)
                attempts = []
                for result in test["results"]:
                    attachments = []
                    for item in result["attachments"]:
                        if item.get("path"):
                            target = (report_dir / item["path"]).resolve()
                            if not target.is_relative_to(report_dir.resolve()) or not target.is_file():
                                raise ValueError(f"broken attachment: {key} {item['name']}")
                        attachments.append((item["name"], item["contentType"]))
                    attempts.append([result["retry"], result["status"], sorted(attachments)])
                tests.append([*key, test["outcome"], attempts])
    if not tests or len(tests) != summary["stats"]["total"]:
        raise ValueError("empty or incomplete Playwright test inventory")
    raw = root / "test-results"
    if not raw.is_dir():
        raise ValueError("missing raw test-results directory")
    return {
        "stats": summary["stats"],
        "tests": sorted(tests),
        "rawFiles": sorted(p.relative_to(raw).as_posix() for p in raw.rglob("*") if p.is_file()),
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: playwright-inventory.py UNPACKED_EVIDENCE")
    print(json.dumps(inventory(Path(sys.argv[1])), ensure_ascii=False, indent=2))
