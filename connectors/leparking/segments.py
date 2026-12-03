"""Public search form and monthly brand/country/year partitioning."""

import json
import re

from lxml import etree, html

from parser import CHALLENGE, content, reload_fields

ROOT = "https://www.leparking.fr/voiture-occasion/"


def document(body):
    try:
        tree = html.fromstring(body.decode("utf-8", "replace"))
    except etree.ParserError:
        tree = None
    if tree is None or not tree.cssselect("#resultats"):
        raise ValueError("blocked" if CHALLENGE.search(body) else "unrecognized_page")
    return tree


def facets(tree, kind):
    result = {}
    pattern = rf"javascript:ctrl\.set_criteria\('{kind}',\s*(\d+),\s*'(.+?)',\s*this\)"
    for node in tree.xpath("//*[@onclick]"):
        match = re.fullmatch(pattern, node.get("onclick", ""))
        count = re.search(
            r"\(([\d\s]+)\)$",
            content(node.getparent() if node.tag == "input" else node),
        )
        if match and count:
            result[match[1]] = (match[2], int("".join(count[1].split())))
    if not result:
        raise ValueError("missing_facets_" + kind)
    return result


def filtered(tree, brand, country=None, years=None, page=1):
    fields = reload_fields(tree, page)
    if fields is None:
        raise ValueError("missing_reload_form")
    ctx, tabs = (json.loads(fields[k]) for k in ("ajax", "tab"))
    criteria = {"id_marque": [str(brand)]}
    if country:
        criteria["id_pays"] = [str(country)]
    ctx["critere"] = criteria
    if years:
        ctx["sliders"]["millesime"].update(cur_min=str(years[0]), cur_max=str(years[1]))
    tabs[ctx["tab_id"]].update(critere=criteria, sliders=ctx["sliders"])
    return dict(fields, ajax=json.dumps(ctx), tab=json.dumps(tabs))


def context(tree):
    fields = reload_fields(tree, None)
    if not fields:
        raise ValueError("missing_reload_form")
    ctx = json.loads(fields["ajax"])
    # A recognized page whose search context lacks the counters or the year slider
    # is classified like any other unknown page instead of escaping as KeyError.
    try:
        years = ctx["sliders"]["millesime"]
        int(ctx["nb_results"]), int(years["min"]), int(years["max"])
    except (KeyError, TypeError, ValueError, OverflowError):
        raise ValueError("unrecognized_page") from None
    return ctx


def check_filter(tree, form):
    actual = context(tree)
    sent = json.loads(form["ajax"])
    if str(actual.get("cur_page")) != str(sent["cur_page"]):
        raise ValueError("pagination_mismatch")
    for key in ("critere", "query"):
        if actual.get(key) != sent.get(key):
            raise ValueError("filter_mismatch")
    for bound in ("cur_min", "cur_max"):
        if actual["sliders"]["millesime"].get(bound) != sent["sliders"][
            "millesime"
        ].get(bound):
            raise ValueError("year_filter_mismatch")
    return int(actual["nb_results"])


def partitions(low, high, threshold, count):
    def split(lo, hi):
        size = count(lo, hi)
        if size <= threshold or lo == hi:
            if size:
                yield lo, hi, size, size > threshold
        else:
            mid = (lo + hi) // 2
            yield from split(lo, mid)
            yield from split(mid + 1, hi)

    for end in (1999, 2009, 2014, 2017, 2020, 2022, high):
        if low <= min(end, high):
            yield from split(low, min(end, high))
            low = end + 1


def plan(db, root_tree, request, threshold, brand_name):
    from psycopg2.extras import execute_values

    from storage import MONTH

    brands = facets(root_tree, "id_marque")
    if brand_name:
        brands = {
            k: v for k, v in brands.items() if v[0].casefold() == brand_name.casefold()
        }
        if not brands:
            raise ValueError("unknown_brand")
    with db, db.cursor() as cur:
        cur.execute("SELECT " + MONTH)
        month = cur.fetchone()[0]
    for brand_id, (brand, _) in brands.items():
        with db, db.cursor() as cur:
            cur.execute(
                "SELECT 1 FROM segment WHERE month=%s AND brand_id=%s LIMIT 1",
                (month, brand_id),
            )
            if cur.fetchone():
                continue

        def probe(country_id=None, years=None, brand_id=brand_id):
            form = filtered(root_tree, brand_id, country_id, years)
            tree = document(request(form))
            size = check_filter(tree, form)
            return tree, size

        brand_tree, _ = probe()
        slider = context(brand_tree)["sliders"]["millesime"]
        batch = []
        for country_id, (country, size) in facets(brand_tree, "id_pays").items():
            if size > threshold and int(slider["max"]) > 0:
                leaves = partitions(
                    int(slider["min"]),
                    int(slider["max"]),
                    threshold,
                    lambda lo, hi, country_id=country_id: probe(country_id, (lo, hi))[
                        1
                    ],
                )
            else:
                leaves = iter([(None, None, size, size > threshold)])
            for lo, hi, expected, capped in leaves:
                batch.append(
                    (
                        month,
                        brand,
                        country,
                        brand_id,
                        country_id,
                        lo,
                        hi,
                        expected,
                        capped,
                    )
                )
        if batch:
            with db, db.cursor() as cur:
                execute_values(
                    cur,
                    "INSERT INTO segment(month,brand,country,brand_id,country_id,year_min,year_max,expected,capped) VALUES %s ON CONFLICT DO NOTHING",
                    batch,
                )
    return "planned"


CHECKPOINT = """UPDATE segment SET status=%s,cursor_page=%s,previous_ids=%s,page_offset=%s,last_run=%s,previous_hash=%s
                WHERE month=%s AND brand_id=%s AND country_id=%s AND year_min IS NOT DISTINCT FROM %s AND year_max IS NOT DISTINCT FROM %s"""


def collect(db, root_tree, request, run, budget):
    from psycopg2.extras import RealDictCursor

    import storage
    from parser import NextPage, parse

    run_ids: set[str] = set()
    while budget:
        with db, db.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                "SELECT * FROM segment WHERE month="
                + storage.MONTH
                + " AND status IN ('pending','active') ORDER BY brand_id,country_id,year_min NULLS FIRST LIMIT 1"
            )
            segment = cur.fetchone()
        if not segment:
            return "complete"
        s = segment
        brand, country = s["brand_id"], s["country_id"]
        lo, hi = s["year_min"], s["year_max"]
        page = s["cursor_page"]
        url = ROOT + f"segment-{brand}-{country}-{lo or 0}-{hi or 0}.html"
        if page > 1:
            url += f"?page={page}"
        form = filtered(
            root_tree, brand, country, (lo, hi) if lo is not None else None, page
        )
        body, record = request(form, url, budget)
        expected = check_filter(document(body), form)
        try:
            rows, rejected, following = parse(body, url)
        except ValueError as exc:
            if str(exc) != "repeated_page":
                raise
            rows, rejected, following = [], 0, None
        seen = set(s["previous_ids"])
        fresh = [r for r in rows if r.source_listing_id not in seen]
        eligible = [r for r in fresh if r.source_listing_id not in run_ids]
        admitted = eligible[:budget]
        run_ids.update(r.source_listing_id for r in admitted)
        budget -= len(admitted)
        status = "active"
        next_page = page
        partial = len(admitted) < len(eligible)
        if partial:
            seen.update(run_ids.intersection(r.source_listing_id for r in fresh))
        else:
            seen.update(r.source_listing_id for r in fresh)
            if expected and not rows and page == 1:
                status = "empty_page"
            elif (
                page > 1
                and not s["page_offset"]
                and (not fresh or record["sha256"] == s["previous_hash"])
            ):
                status = "repeated_page"
            elif following == "unsupported_pagination":
                status = "partial_pagination"
            elif page >= 80 and (following or s["capped"]):
                status = "capped"
            elif not isinstance(following, NextPage):
                status = "complete"
            else:
                next_page += 1

        checkpoint_args = (
            status,
            next_page,
            sorted(seen),
            int(partial),
            run,
            record["sha256"],
            s["month"],
            brand,
            country,
            lo,
            hi,
        )
        try:
            storage.save(
                db,
                record,
                admitted,
                rejected,
                lambda cur, values=checkpoint_args: cur.execute(CHECKPOINT, values),
            )
        except storage.QuotaExceeded:
            storage.save(db, record, [], rejected)
            return "quota_exceeded"
    return "limit_reached"
