"""Offline model directory parser and atomic directory refresh."""

import json
import re
import time
from datetime import datetime
from functools import partial
from pathlib import Path, PurePosixPath

from lxml import etree, html
from psycopg2.extras import execute_values

import archive
import segments
from parser import CHALLENGE, content

BASE = "https://www.leparking.fr/modeles/"
MAX_CHECKPOINT_AGE = 7 * 86400
MODEL_URL = re.compile(re.escape(BASE) + r"[a-z0-9]+(?:-[a-z0-9]+)*\.html")


ACRONYMS = frozenset(
    json.loads(Path(__file__).with_name("brand_display.json").read_text())
)


SMALL_WORDS = frozenset(
    ["and", "et", "de", "du", "des", "la", "le", "von", "van", "di", "da"]
)
# These two archived headings differ from their canonical index entries.
HEADING_ALIASES = {"PUMA": "PUMA^", "RUF": "RUF^"}
# Single-link cards omit both enclosing div ends and the li end. Restore
# only the observed boundary so libxml does not truncate deeply nested cards.
OPEN_CARD = re.compile(
    r'(<div class="my-model-link"><div class="bg-my-model-link">'
    r'<a href="/voiture-occasion/[^"<>]+">[^<>]*</a>)(?=<li><div class="btn-view-link">)'
)


def display_name(brand, index_label=""):
    if not index_label.isupper() and not index_label.islower() and index_label:
        return index_label

    def format_word(match):
        word = match[0]
        if word in ACRONYMS or (
            word == brand and re.fullmatch(r"[B-DF-HJ-NP-TV-Z]{2,4}", word)
        ):
            return word
        if match.start() and word.lower() in SMALL_WORDS:
            return word.lower()
        return word.title()

    display = re.sub(r"[^\W_]+", format_word, brand)
    return re.sub(r"\bM[cC][ -]?([A-Za-z])", lambda m: "Mc" + m[1].upper(), display)


def models(body, brand, url, index_label=""):
    try:
        tree = html.fromstring(
            OPEN_CARD.sub(r"\1</div></div></li>", body.decode("utf-8"))
        )
    except (UnicodeError, etree.ParserError):
        raise ValueError(
            "blocked" if CHALLENGE.search(body) else "unrecognized_page"
        ) from None
    sections = tree.cssselect("#large-content > section.modeles")
    if not sections and CHALLENGE.search(body):
        raise ValueError("blocked")
    if len(sections) != 1 or tree.xpath('//link[@rel="canonical"]/@href') != [url]:
        raise ValueError("unrecognized_page")
    section = sections[0]
    headings = section.xpath("./h1")
    counts = section.cssselect("p.number-result")
    results = section.cssselect("section.result-modele")
    if (
        len(headings) != 1
        or content(headings[0]).upper() not in (brand, HEADING_ALIASES.get(brand))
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
    display = display_name(brand, index_label)
    return display, rows or [(None, None)]


def refresh(db, root, request, receipt=None):
    # A private per-archive checkpoint holds only validated response digests and capture times.
    checkpoint = root / "taxonomy.checkpoint"
    state = {}
    if (
        checkpoint.exists()
        and time.time() - checkpoint.stat().st_mtime <= MAX_CHECKPOINT_AGE
    ):
        state = json.loads(checkpoint.read_bytes())
        if segments.INDEX in state and (
            time.time()
            - datetime.fromisoformat(state[segments.INDEX]["observed_at"]).timestamp()
            > MAX_CHECKPOINT_AGE
        ):
            state = {}
    if receipt is None:
        receipt = {}
    failed: list[str] = []
    receipt.update(collisions=0, failed_brands=failed)

    def read(url, parse):
        if url in state and (root / (state[url]["sha256"] + ".gz")).is_file():
            digest = state[url]["sha256"]
            try:
                body = archive.read_body(root, digest)
            except ValueError as exc:
                if str(exc) != "archive_integrity":
                    raise
                (root / (digest + ".gz")).unlink()
                del state[url]
                archive.atomic(checkpoint, json.dumps(state).encode())
            else:
                return parse(body)
        body, record = request(url)
        result = parse(body)
        state[url] = {key: record[key] for key in ("sha256", "observed_at")}
        archive.atomic(checkpoint, json.dumps(state).encode())
        return result

    brands = read(segments.INDEX, segments.brand_directory)
    entries = {}
    for brand, (search_url, index_label) in brands.items():
        slug = PurePosixPath(search_url).stem
        url = BASE + slug + ".html"
        try:
            display, models_found = read(
                url, partial(models, brand=brand, url=url, index_label=index_label)
            )
        except ValueError as exc:
            if str(exc) not in {"http_error", "server_error", "unrecognized_page"}:
                raise
            failed.append(brand)
            if len(failed) * 20 > len(brands):
                raise ValueError("too_many_failed_brands")
            entries[brand] = [
                (
                    brand,
                    display_name(brand, index_label),
                    None,
                    slug,
                    None,
                    state[segments.INDEX]["observed_at"],
                )
            ]
            continue
        entries[brand] = [
            (brand, display, model, slug, model_id, state[url]["observed_at"])
            for model, model_id in models_found
        ]
    with db, db.cursor() as cur:
        cur.execute("SELECT * FROM aw_leparking.clear_taxonomy(%s::text[])", (failed,))
        previous: dict[str, list] = {}
        for row in cur.fetchall():
            previous.setdefault(row[0], []).append(row)
        rows = [row for brand in brands for row in previous.get(brand, entries[brand])]
        inserted = execute_values(
            cur,
            """INSERT INTO aw_leparking.taxonomy_site
               (brand, brand_display, model, brand_slug, model_id, seen_at) VALUES %s
               ON CONFLICT (brand_key, model_key) DO NOTHING RETURNING 1""",
            rows,
            fetch=True,
        )
        receipt["collisions"] = len(rows) - len(inserted)
    checkpoint.unlink()
