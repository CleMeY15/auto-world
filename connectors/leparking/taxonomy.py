"""Offline model directory parser and atomic directory refresh."""

import json
import re
from functools import partial
from pathlib import PurePosixPath

from lxml import etree, html
from psycopg2.extras import execute_values

import archive
import segments
from parser import CHALLENGE, content

BASE = "https://www.leparking.fr/modeles/"
MODEL_URL = re.compile(re.escape(BASE) + r"[a-z0-9]+(?:-[a-z0-9]+)*\.html")


def models(body, brand, url):
    if CHALLENGE.search(body):
        raise ValueError("blocked")
    try:
        tree = html.fromstring(body.decode("utf-8"))
    except (UnicodeError, etree.ParserError):
        raise ValueError("unrecognized_page") from None
    sections = tree.cssselect("#large-content > section.modeles")
    if len(sections) != 1 or tree.xpath('//link[@rel="canonical"]/@href') != [url]:
        raise ValueError("unrecognized_page")
    section = sections[0]
    headings = section.xpath("./h1")
    counts = section.cssselect("p.number-result")
    results = section.cssselect("section.result-modele")
    if (
        len(headings) != 1
        or content(headings[0]).upper() != brand
        or len(counts) != 1
        or len(results) != 1
    ):
        raise ValueError("unrecognized_page")
    count = re.fullmatch(r"([0-9]+) modèle\(s\) trouvé\(s\)", content(counts[0]))
    labels = results[0].cssselect("li > div.btn-view-link > div.bg-view-link")
    if not count or len(labels) != int(count[1]):
        raise ValueError("unrecognized_page")
    rows = []
    for label in labels:
        name = content(label)
        item = label.getparent().getparent()
        ids = item.xpath(
            './@id_modele | ./@data-id-modele | ./input[@name="id_modele"]/@value'
        )
        if (
            not name
            or name == "-"
            or (ids and (len(set(ids)) != 1 or not ids[0].isdecimal()))
        ):
            raise ValueError("unrecognized_page")
        rows.append((name, ids[0] if ids else None))
    return rows or [(None, None)]


def refresh(db, root, request):
    # A private per-archive checkpoint holds only validated response digests and capture times.
    checkpoint = root / "taxonomy.checkpoint"
    state = json.loads(checkpoint.read_bytes()) if checkpoint.exists() else {}

    def read(url, parse):
        if url in state and (root / (state[url]["sha256"] + ".gz")).is_file():
            body = archive.read_body(root, state[url]["sha256"])
            result = parse(body)
        else:
            body, receipt = request(url)
            if CHALLENGE.search(body):
                raise ValueError("blocked")
            result = parse(body)
            state[url] = {key: receipt[key] for key in ("sha256", "observed_at")}
            archive.atomic(checkpoint, json.dumps(state).encode())
        return result

    brands = read(segments.INDEX, segments.brand_index)
    rows = []
    for brand, search_url in brands.items():
        slug = PurePosixPath(search_url).stem
        url = BASE + slug + ".html"
        for model, model_id in read(url, partial(models, brand=brand, url=url)):
            rows.append((brand, model, slug, model_id, state[url]["observed_at"]))
    with db, db.cursor() as cur:
        cur.execute("SELECT aw_leparking.clear_taxonomy()")
        execute_values(
            cur,
            """INSERT INTO aw_leparking.taxonomy
                       (brand, model, brand_slug, model_id, seen_at) VALUES %s""",
            rows,
        )
    checkpoint.unlink()
