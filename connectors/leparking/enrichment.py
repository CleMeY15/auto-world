"""Deterministic extraction of display fields from a single result and its Vehicle."""

import json
import re
from datetime import datetime
from html import unescape
from typing import Any


def clean(value):
    if not isinstance(value, str):
        return None
    return " ".join(re.sub(r"[\x00-\x1f]", " ", unescape(value)).split()) or None


def get(obj, *path):
    for key in path:
        obj = obj.get(key) if isinstance(obj, dict) else None
    return obj


def metadata(tree):
    # libxml may nest consecutive malformed <li>s. Bind by document order,
    # resetting on every result including premium cards outside our grammar.
    result = {}
    item = None
    current: dict[str, Any] | None = None
    image = None
    for node in tree.iter():
        classes = (node.get("class") or "").split()
        if "li-result" in classes:
            item, current, image = node, None, None
        if (
            node.tag == "img"
            and node.xpath("ancestor::picture")
            and node.xpath('ancestor::div[@class="figure"]')
        ):
            image = node.get("src")
        if "right-result-bloc" in classes:
            current = {"image": image}
            result[node] = current
            if item is not None:
                current["holder"] = item.get("data-id") or next(
                    (
                        c[7:]
                        for c in item.get("class", "").split()
                        if c.startswith("holder-")
                    ),
                    None,
                )
        if current is None:
            continue
        if "link-mysite" in classes:
            for a in node.cssselect("a[href]")[:1]:
                current.update(seller=clean(a.text_content()), link=a.get("href"))
        if node.tag == "script" and node.get("type") == "application/ld+json":
            try:
                data = json.loads(node.text or "", strict=False)
                if isinstance(data, dict) and data.get("@type") == "Vehicle":
                    current["vehicle"] = data
            except (ValueError, RecursionError):
                current["invalid"] = True
            current = None
    return result


def digits(value, minimum=0, maximum=2147483647):
    s = str(value)
    if re.fullmatch(r"[0-9]{1,18}", s) and minimum <= int(s) <= maximum:
        return int(s)
    return None


def extract(card, meta, row):
    from urllib.parse import urljoin

    from parser import BASE, LINK, content

    def first(selector):
        nodes = card.cssselect(selector)
        return content(nodes[0]) or None if nodes else None

    v = meta.get("vehicle", {})
    anomalies = int(meta.get("invalid", False))
    key = row.source_listing_id
    raw_url = clean(get(v, "offers", "url"))
    try:
        offer_url = urljoin(BASE, raw_url) if raw_url else ""
        verified = LINK.fullmatch(offer_url)
    except ValueError:
        verified = None
    if raw_url and (not verified or (verified[1] or verified[2]) != key):
        v, verified = {}, None
        anomalies += 1
    addr = get(v, "offers", "availableAtOrFrom", "address")
    parts = [
        content(n) or None for n in card.cssselect("a.tag_f_titre > span.title-block")
    ]
    parts += [None] * 3
    code = next(
        (
            c.upper()
            for n in card.cssselect(".location .sprite")
            for c in n.get("class").split()
            if re.fullmatch("[a-z]{2}", c)
        ),
        row.country,
    )
    country = clean(get(addr, "addressCountry", "name"))
    label = first(".location .upper")
    region = clean(get(addr, "addressRegion"))
    country_card: str | None
    if code == "FR":
        country_card = "FRANCE"
    else:
        country_card = label if label != region else None

    def prefer(card_value, ld_value):
        nonlocal anomalies
        if (
            card_value is not None
            and ld_value is not None
            and str(card_value).casefold() != str(ld_value).casefold()
        ):
            anomalies += 1
        return card_value if card_value is not None else ld_value

    currency = clean(get(v, "offers", "priceCurrency"))
    price = digits(get(v, "offers", "price"), 1) if currency == "EUR" else None
    old = first("p.old-prix s")
    images = get(v, "image") or meta.get("image")
    photos = [
        x
        for x in (images if isinstance(images, list) else [images])
        if isinstance(x, str)
        and re.fullmatch(r"https://(?:cloud|img)\.leparking\.fr/[A-Za-z0-9_./%~-]+", x)
    ]
    category = re.search(
        r"\bCatégorie\s+(.+)$", clean(get(v, "description")) or "", re.IGNORECASE
    )
    date = first("p.btn-publication")
    try:
        published = datetime.strptime(date or "", "%d/%m/%Y").date()
    except ValueError:
        published = None
    seller = meta.get("seller") or ""
    link = urljoin(BASE, meta.get("link") or "")
    original = next(
        (
            u
            for u in [link, row.url]
            if re.fullmatch(
                r"https://www\.leparking\.fr/tools/" + key + r"/0/[LDT]/P\.html", u
            )
        ),
        BASE + f"/tools/{key}/0/L/P.html",
    )
    detail = (
        offer_url
        if verified and verified[1]
        else (row.url if "/voiture-occasion-detail/" in row.url else None)
    )
    if detail and not re.fullmatch(
        r"https://(?:www\.)?leparking\.fr/voiture-occasion-detail/(?:[\w'~-]+/+)+"
        + key
        + r"\.html",
        detail,
    ):
        detail = None
    return {
        "internal_id": digits(meta.get("holder"), 1, 10**18),
        "brand": parts[0] or clean(get(v, "brand")),
        "model": parts[1] or clean(get(v, "model")),
        "version": parts[2],
        "price_eur": prefer(row.price_eur, price),
        "currency": "EUR" if row.price_eur else currency,
        "old_price_eur": digits((old or "").removesuffix("€").replace(" ", ""), 1),
        "year": prefer(row.year, digits(get(v, "productionDate"), 1000, 2999)),
        "mileage_km": prefer(
            row.mileage_km,
            digits(get(v, "mileageFromOdometer", "value"))
            if get(v, "mileageFromOdometer", "unitCode") == "KM"
            else None,
        ),
        "fuel": row.fuel or clean(get(v, "fuelType")),
        "gearbox": row.gearbox or clean(get(v, "vehicleTransmission")),
        "postal_code": row.postal_code or clean(get(addr, "postalCode")),
        "country": code,
        "country_code": code,
        "country_name": prefer(country_card, country),
        "region": region,
        "published_on": published,
        "color": clean(get(v, "color")),
        "category": category[1] if category else None,
        "engine": clean(get(v, "vehicleEngine", "name")),
        "sponsored": bool(card.cssselect(".sponsor")),
        "seller_site": seller.lower()
        if re.fullmatch(r"(?:[\w-]+\.)+[A-Za-z]{2,}", seller)
        else None,
        "photos": list(dict.fromkeys(photos)) or None,
        "original_url": original,
        "detail_url": detail,
        "anomalies": anomalies,
    }
