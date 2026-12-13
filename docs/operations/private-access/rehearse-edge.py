"""Rehearse the host activation using only a temporary nginx runtime."""
import argparse
import importlib
from pathlib import Path
import sys
import tempfile

args = argparse.ArgumentParser()
args.add_argument("publisher", type=Path)
args.add_argument("member_template", type=Path)
args.add_argument("--prepared", metavar="SHA")
options = args.parse_args()
sys.path[:0] = [str(options.publisher.resolve()), "/usr/local/libexec/aw-private-publish"]
edge = importlib.import_module("catalog_edge")
base = edge.NGINX.read_bytes()
assert edge.fingerprint(base) == edge.LEGACY
member = options.member_template.read_bytes()
assert edge.fingerprint(member) == edge.MEMBER_TEMPLATE
selected = edge.member_only(member)
if options.prepared:
    metadata = edge.RELEASES / options.prepared / "product/INSTALLATION.json"
    assert edge.select(metadata, options.prepared) == selected
for template in (edge.select(edge.LIVE), selected):
    with tempfile.TemporaryDirectory() as directory:
        runtime = Path(directory)
        config = runtime / "nginx.conf"
        config.write_bytes(edge.render(base, "loopback", runtime, runtime))
        edge.activate(base, template, "loopback", runtime, runtime)
        assert config.read_bytes() == edge.render(template, "loopback", runtime, runtime)
        assert b"@RECETTE_ENABLED@" not in config.read_bytes()
        assert b"listen 127.0.0.1:18443" in config.read_bytes()
print("Rendu et activation temporaires vérifiés")
