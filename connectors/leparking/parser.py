"""Parsing offline. The result-card identity grammar comes from TASK-0148."""

import json
import re
from dataclasses import dataclass, replace
from datetime import date
from urllib.parse import urljoin

from lxml import html

from enrichment import extract, metadata

BASE = "https://www.leparking.fr"
RESULT = re.compile(
    r"https://www\.leparking\.fr/voiture-occasion/[a-z0-9]+(?:-[a-z0-9]+)*\.html(?:\?page=[1-9][0-9]{0,5})?"
)
LINK = re.compile(
    r"https://(?:www\.)?leparking\.fr/(?:voiture-occasion-detail/(?:[^/?#\\\s]+/+)+([A-Z0-9]{8})\.html|tools/([A-Z0-9]{8})/[0-9]+/[DT]/P\.html)"
)
NUMBER = r"(?:[0-9]{1,9}|[0-9]{1,3}(?: [0-9]{3}){1,2})"
CHALLENGE = re.compile(
    rb"captcha|challenge-form|cf-turnstile|cf-chl-|challenge-platform|verify (?:that )?you are human|access denied|just a moment\.\.\.|v\xc3\xa9rifiez que vous \xc3\xaates humain",
    re.IGNORECASE,
)
TAB_KEYS = ("tab_id", "cur_page", "cur_trie", "query", "critere", "sliders", "req_num")


def result_url(url):
    if not RESULT.fullmatch(url):
        raise ValueError("invalid_result_url")
    return url.removesuffix("?page=1")


def content(node):
    return " ".join(re.sub(r"[\x00-\x1f]", " ", " ".join(node.itertext())).split())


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
    internal_id: int | None = None
    brand: str | None = None
    model: str | None = None
    version: str | None = None
    currency: str | None = None
    old_price_eur: int | None = None
    published_on: date | None = None
    color: str | None = None
    category: str | None = None
    engine: str | None = None
    country_code: str | None = None
    country_name: str | None = None
    region: str | None = None
    seller_site: str | None = None
    original_url: str | None = None
    detail_url: str | None = None
    photos: list[str] | None = None
    seller_type: str | None = None
    sponsored: bool | None = None
    anomalies: int | None = None


@dataclass(frozen=True)
class NextPage:
    url: str
    form: dict[str, str] | None = None


def reload_fields(tree, page):
    forms = tree.cssselect('form#fullreload[action="/"][method="post"]')
    if len(forms) != 1:
        return None
    values = forms[0].form_values()
    fields = dict(values)
    if len(fields) != len(values):
        return None
    if not {"ajax", "tab", "reload"} <= fields.keys():
        return None
    scripts = "\n".join(tree.xpath("//script/text()"))

    def payload(field, variable):
        if fields[field]:
            return json.loads(fields[field])
        match = re.search(r"(?m)^\s*var\s+" + variable + r"\s*=\s*", scripts)
        if match:
            return json.JSONDecoder().raw_decode(scripts, match.end())[0]
        return None

    try:
        context = payload("ajax", "context")
        tabs = payload("tab", "tabs")
        if not isinstance(context, dict):
            return None
        tab_id = context.get("tab_id")
        if not isinstance(tab_id, str):
            return None
        if tabs == []:
            # Observed on 2 Dec 2026: pages served in reply to the reload POST declare
            # `var tabs = [];`. Rebuild the active tab from the page's own context with
            # the keys the first (GET) page uses for that tab.
            tabs = {tab_id: {k: context[k] for k in TAB_KEYS if k in context}}
        if not isinstance(tabs, dict) or not isinstance(tabs.get(tab_id), dict):
            return None
        if page is not None:
            context["cur_page"] = tabs[tab_id]["cur_page"] = page
        fields.update(ajax=json.dumps(context), tab=json.dumps(tabs))
        return fields
    except ValueError:
        return None


def parse(body, url):
    tree = html.fromstring(body.decode("utf-8", "replace") or "<html/>")
    requested = url.partition("?page=")[2]
    next_number = int(requested or 1) + 1
    form = reload_fields(tree, next_number)
    enrichment = metadata(tree)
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
            if node.getparent() is None:
                raise ValueError("unrecognized_page")
            node.drop_tree()
    if not tree.cssselect("#resultats"):
        if CHALLENGE.search(body):
            raise ValueError("blocked")
        raise ValueError("unrecognized_page")
    selected = {
        content(n) for n in tree.cssselect(".pagin .pagin_selected") if content(n)
    }
    cards = tree.cssselect("#resultats div.right-result-bloc")
    if requested and not cards:
        raise ValueError("repeated_page")
    if requested and selected != {requested}:
        raise ValueError("pagination_mismatch")
    rows: dict[str, Listing] = {}
    rejected = 0
    conflicts: set[str] = set()
    for card in cards:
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
            or len(specs) not in (0, 5)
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
        row = replace(row, **extract(card, enrichment.get(card, {}), row))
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
        if js and int(js[1]) == next_number and form is not None:
            return (
                list(rows.values()),
                rejected,
                NextPage(
                    url.partition("?")[0] + "?page=" + str(next_number), form=form
                ),
            )
        candidate = urljoin(url, links[0].get("href", ""))
        next_url = (
            NextPage(candidate)
            if RESULT.fullmatch(candidate)
            and candidate == url.partition("?")[0] + f"?page={next_number}"
            else "unsupported_pagination"
        )
    return list(rows.values()), rejected, next_url
