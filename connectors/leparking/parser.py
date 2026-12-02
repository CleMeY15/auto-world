"""Parsing offline. The result-card identity grammar comes from TASK-0148."""

import re
from dataclasses import dataclass, replace
from urllib.parse import urljoin

from lxml import html

BASE = "https://www.leparking.fr"
RESULT = re.compile(
    r"https://www\.leparking\.fr/voiture-occasion/[a-z0-9]+(?:-[a-z0-9]+)*\.html(?:\?page=[1-9][0-9]{0,5})?"
)
LINK = re.compile(
    r"https://(?:www\.)?leparking\.fr/(?:voiture-occasion-detail/(?:[^/?#\\\s]+/+)+([A-Z0-9]{8})\.html|tools/([A-Z0-9]{8})/[0-9]+/[DT]/P\.html)"
)
NUMBER = r"(?:[0-9]{1,9}|[0-9]{1,3}(?: [0-9]{3}){1,2})"
CHALLENGE = re.compile(
    rb"cf-chl-|challenge-platform|verify (?:that )?you are human|access denied|just a moment\.\.\.|v\xc3\xa9rifiez que vous \xc3\xaates humain",
    re.IGNORECASE,
)


def result_url(url):
    if not RESULT.fullmatch(url):
        raise ValueError("invalid_result_url")
    return url


def content(node):
    return " ".join(" ".join(node.itertext()).split())


def number(value, suffix):
    match = re.fullmatch(f"({NUMBER}) {suffix}", value, re.IGNORECASE)
    return int(match[1].replace(" ", "")) if match else None


@dataclass(frozen=True)
class Listing:
    source_listing_id: str
    url: str
    title: str
    price_eur: int | None
    year: int | None
    mileage_km: int | None
    fuel: str | None
    gearbox: str | None
    postal_code: str | None
    country: str | None


@dataclass(frozen=True)
class NextPage:
    url: str
    via_form: bool = False


def parse(body, url):
    tree = html.fromstring(body.decode("utf-8", "replace") or "<html/>")
    for node in tree.xpath(
        "//*[@hidden or @aria-hidden='true' or self::template or self::script or self::style or self::noscript or @style]"
    ):
        style = re.sub(r"\s+", "", node.get("style", "")).lower()
        if (
            "style" not in node.attrib
            or "display:none" in style
            or "visibility:hidden" in style
            or "hidden" in node.attrib
            or node.get("aria-hidden") == "true"
        ):
            node.drop_tree()
    requested = url.partition("?page=")[2]
    selected = {
        content(n) for n in tree.cssselect(".pagin .pagin_selected") if content(n)
    }
    if requested and selected != {requested}:
        raise ValueError("pagination_mismatch")
    if not tree.cssselect("#resultats"):
        if re.search(rb"captcha|challenge-form|cf-turnstile", body, re.IGNORECASE):
            raise ValueError("blocked")
        raise ValueError("unrecognized_page")
    rows: dict[str, Listing] = {}
    rejected = 0
    conflicts: set[str] = set()
    for card in tree.cssselect("#resultats div.right-result-bloc"):
        urls = {}
        titles = set()
        for a in card.cssselect("a.tag_f_titre, a.btn-plus"):
            href = urljoin(BASE, a.get("href", ""))
            link = LINK.fullmatch(href)
            if link:
                urls[href] = link[1] or link[2]
            if "tag_f_titre" in a.get("class", "").split() and content(a):
                titles.add(content(a))
        if not titles:
            titles = {content(h) for h in card.cssselect("h2, h3") if content(h)}
        keys = set(urls.values())
        prices = {content(p) for p in card.cssselect("p.prix") if content(p)}
        specs = [content(li) for li in card.cssselect("ul.info > li")]
        countries = {
            c[5:].upper()
            for e in card.cssselect("[class]")
            for c in e.get("class").split()
            if re.fullmatch("flag-[a-z]{2}", c)
        }
        if (
            len(keys) != 1
            or len(titles) != 1
            or len(prices) > 1
            or len(specs) > 5
            or len(countries) > 1
        ):
            rejected += 1
            conflicts.update(keys)
            continue
        key = keys.pop()
        fuel, km, year, gearbox, postal = (specs + [""] * 5)[:5]
        row = Listing(
            key,
            min(urls, key=lambda u: ("/tools/" in u, u)),
            titles.pop(),
            number(prices.pop(), "€") or None if prices else None,
            int(year) if re.fullmatch("[12][0-9]{3}", year) else None,
            number(km, "km"),
            fuel or None,
            gearbox or None,
            postal or None,
            next(iter(countries), None),
        )
        if key in rows:
            preferred = min((rows[key].url, row.url), key=lambda u: ("/tools/" in u, u))
            rows[key] = replace(rows[key], url=preferred)
            row = replace(row, url=preferred)
        if key in rows and row != rows[key]:
            conflicts.add(key)
            rejected += 1
        rows[key] = row
    for key in conflicts:
        if rows.pop(key, None):
            rejected += 1
    links = tree.cssselect(".pagin .btn-next a, a[rel=next]")
    next_url = None
    if links:
        js = re.fullmatch(
            r"javascript:ctrl\.set_pageReload\(([0-9]{1,6})\)", links[0].get("href", "")
        )
        if (
            js
            and int(js[1]) == int(requested or 1) + 1
            and tree.cssselect('form#fullreload[action="/"][method="post"]')
        ):
            return (
                list(rows.values()),
                rejected,
                NextPage(url.partition("?")[0] + "?page=" + js[1], via_form=True),
            )
        candidate = urljoin(url, links[0].get("href", ""))
        next_url = (
            NextPage(candidate)
            if RESULT.fullmatch(candidate)
            else "unsupported_pagination"
        )
    return list(rows.values()), rejected, next_url
