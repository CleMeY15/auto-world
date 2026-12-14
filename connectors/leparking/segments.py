"""Public search form and monthly brand/country/year partitioning."""

import json
import re
import sys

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


def facets(tree, kind, required=True):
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
    if required and not result:
        raise ValueError("missing_facets_" + kind)
    return result


def filtered(tree, brand, country=None, years=None, page=1, model=None):
    return filter_fields(reload_fields(tree, page), brand, country, years, page, model)


def filter_fields(fields, brand, country, years, page, model):
    if fields is None:
        raise ValueError("missing_reload_form")
    ctx, tabs = (json.loads(fields[k]) for k in ("ajax", "tab"))
    ctx["cur_page"] = tabs[ctx["tab_id"]]["cur_page"] = page
    criteria = {"id_marque": [str(brand)]}
    if country:
        criteria["id_pays"] = [str(country)]
    if model is not None:
        criteria["id_modele"] = [str(model)]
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


def bound(value):
    """Compare an integer bound with its text; never match any other type.

    Le Parking sends bounds as strings and may echo an integer. A float,
    boolean, list or object is never accepted, even when sent unchanged.
    """
    if value is None or isinstance(value, str):
        return value
    if isinstance(value, int) and not isinstance(value, bool):
        return str(value)
    return object()


def check_filter(tree, form):
    actual = context(tree)
    sent = json.loads(form["ajax"])
    page = sent.get("cur_page")
    if page is None or bound(actual.get("cur_page")) != bound(page):
        raise ValueError("pagination_mismatch")
    for key in ("critere", "query"):
        if actual.get(key) != sent.get(key):
            raise ValueError("filter_mismatch")
    for edge in ("cur_min", "cur_max"):
        if bound(actual["sliders"]["millesime"].get(edge)) != bound(
            sent["sliders"]["millesime"].get(edge)
        ):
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

    for lo, hi in year_windows(low, high):
        yield from split(lo, hi)


def year_windows(low, high, existing=()):
    # Historic bounds guide the new plan. Include any years between old leaves
    # and both newly exposed ends of the live slider.
    cuts = {1999, 2009, 2014, 2017, 2020, 2022, high}
    for lo, hi in existing:
        cuts.update((lo - 1, hi))
    for end in sorted(x for x in cuts if low <= x <= high):
        yield low, end
        low = end + 1


def next_segment_sql():
    """Next segment to read. Country priority first; within a country, the brand
    with the fewest listings read this month goes next, page by page, so that every
    brand reaches the catalogue early instead of one brand after another
    (owner request, 3 Dec 2026)."""
    import storage

    return (
        """SELECT s.* FROM segment s JOIN (
               SELECT country_id,sum(expected) AS volume FROM segment WHERE month="""
        + storage.MONTH
        + """ AND model_id IS NULL GROUP BY country_id
             ) totals USING(country_id) JOIN (
               SELECT country_id,brand_id,sum(cardinality(previous_ids)) AS done
                 FROM segment WHERE month="""
        + storage.MONTH
        + """ GROUP BY country_id,brand_id
             ) progress USING(country_id,brand_id) WHERE month="""
        + storage.MONTH
        + """ AND status IN ('pending','active') AND coalesce(model_sum,0)=0
              ORDER BY array_position(%s::text[],upper(country)) NULLS LAST, volume DESC,
                       country_id,progress.done,brand_id,year_min NULLS FIRST,
                       model_id NULLS FIRST LIMIT 1"""
    )


INDEX = "https://www.leparking.fr/marque.html"
PRIORITY = (
    "FRANCE",
    "BELGIQUE",
    "ALLEMAGNE",
    "ESPAGNE",
    "ITALIE",
    "SUISSE",
    "LUXEMBOURG",
)


def brand_directory(body):
    try:
        tree = html.fromstring(body.decode("utf-8", "replace"))
    except etree.ParserError:
        raise ValueError("unrecognized_page") from None
    brands: dict[str, tuple[str, str]] = {}
    for link in tree.xpath('//a[starts-with(@href,"modeles/")]'):
        match = re.fullmatch(
            r"modeles/([a-z0-9]+(?:-[a-z0-9]+)*)\.html", link.get("href")
        )
        if not match:
            raise ValueError("unrecognized_page")
        label = content(link)
        name = label.upper()
        url = ROOT + match[1] + ".html"
        if not name or (name in brands and brands[name][0] != url):
            raise ValueError("unrecognized_page")
        if name not in brands or (not label.isupper() and not label.islower()):
            brands[name] = (url, label)
    if not brands:
        raise ValueError("blocked" if CHALLENGE.search(body) else "unrecognized_page")
    return brands


def brand_index(body):
    return {name: url for name, (url, _) in brand_directory(body).items()}


def resolve_brand(tree, brand):
    if not brand:
        raise ValueError("brand_identity_mismatch")
    labels = tree.xpath('//input[@name="bmarque"]/@value')
    ids = tree.xpath('//input[@name="id_marque"]/@value')
    if labels == [brand] and len(ids) == 1 and re.fullmatch(r"[1-9][0-9]*", ids[0]):
        return ids[0]
    # Some single-brand pages omit the hidden search form (e.g. Lexus).
    # Read the selected facet and literal card attributes, never follow lead links.
    selected = tree.xpath(
        '//div[@id="id_marque"]//li[contains(@class,"checked-item")]/label'
    )
    label = (
        re.sub(r"\s*\([\d\s]+\)$", "", content(selected[0])).upper()
        if len(selected) == 1
        else ""
    )
    if not ids and not labels and len(selected) == 1 and label == brand:
        candidates = set(
            re.findall(
                r"&id_marque=([1-9][0-9]*)&",
                " ".join(tree.xpath("//*[@onclick]/@onclick")),
            )
        )
        if len(candidates) == 1:
            return candidates.pop()
    raise ValueError("brand_identity_mismatch")


def plan_country(db, key, brand, country, size, bounds, threshold, probe):
    from psycopg2.extras import execute_values

    month, brand_id, country_id = key
    with db, db.cursor() as cur:
        cur.execute(
            "SELECT 1 FROM country_plan WHERE month=%s AND brand_id=%s AND country_id=%s",
            key,
        )
        if cur.fetchone():
            return
        cur.execute(
            """SELECT year_min,year_max,expected,capped FROM segment
                       WHERE month=%s AND brand_id=%s AND country_id=%s AND model_id IS NULL""",
            key,
        )
        existing = cur.fetchall()

    requests = 0
    last_tree = None

    def count(lo, hi):
        nonlocal requests, last_tree
        requests += 1
        last_tree, total = probe(brand_id, country_id, (lo, hi))
        return total

    leaves = existing or (
        partitions(bounds[0], bounds[1], threshold, count)
        if size > threshold and bounds[1] > 0
        else [(None, None, size, size > threshold)]
    )
    rows = []
    splits = []
    for lo, hi, expected, capped in leaves:
        prefix = (month, brand, country, brand_id, country_id, lo, hi)
        if not existing:
            rows.append((*prefix, expected, capped, None, None))
        if capped and lo is not None and lo == hi:
            parent = count(lo, hi) if existing else expected
            models = facets(last_tree, "id_modele", required=False)
            splits.append((sum(v for _, v in models.values()), parent, *key, lo, hi))
            for model_id, (model, total) in models.items():
                if total:
                    rows.append((*prefix, total, total > threshold, model_id, model))

    with db, db.cursor() as cur:
        if rows:
            execute_values(
                cur,
                """INSERT INTO segment(month,brand,country,brand_id,country_id,
                year_min,year_max,expected,capped,model_id,model) VALUES %s""",
                rows,
            )
        cur.executemany(
            """UPDATE segment SET model_sum=%s,split_expected=%s WHERE month=%s AND brand_id=%s
                        AND country_id=%s AND year_min=%s AND year_max=%s AND model_id IS NULL""",
            splits,
        )
        cur.execute(
            "INSERT INTO country_plan VALUES (%s,%s,%s,%s,%s)", (*key, size, requests)
        )


def plan(db, root_tree, request, threshold, brand_name, countries=(), get=None):
    from psycopg2.extras import Json

    from storage import MONTH

    if countries and set(countries) - {
        name.upper() for name, _ in facets(root_tree, "id_pays").values()
    }:
        raise ValueError("unknown_country")
    known = {
        name.upper(): key for key, (name, _) in facets(root_tree, "id_marque").items()
    }
    targets = dict.fromkeys(known)
    wanted = brand_name.upper() if brand_name else None
    if get and wanted not in known:
        targets.update(brand_index(get(INDEX)))
    if wanted:
        if wanted not in targets:
            raise ValueError("unknown_brand")
        targets = {wanted: targets[wanted]}
    with db, db.cursor() as cur:
        cur.execute("SELECT " + MONTH)
        month = cur.fetchone()[0]

    def probe(brand_id, country_id=None, years=None):
        form = filtered(root_tree, brand_id, country_id, years)
        tree = document(request(form))
        return tree, check_filter(tree, form)

    unresolved = []
    for brand, url in targets.items():
        with db, db.cursor() as cur:
            cur.execute(
                "SELECT brand_id,countries,year_min,year_max FROM brand_plan WHERE month=%s AND brand=%s",
                (month, brand),
            )
            saved = cur.fetchone()
        if saved:
            brand_id, counts, low, high = saved
        else:
            if brand in known:
                brand_id = known[brand]
                tree, total = probe(brand_id)
            else:
                tree = document(get(url))
                try:
                    brand_id = resolve_brand(tree, brand)
                except ValueError:
                    unresolved.append(brand)
                    continue
                total = int(context(tree)["nb_results"])
            slider = context(tree)["sliders"]["millesime"]
            low, high = int(slider["min"]), int(slider["max"])
            counts = facets(tree, "id_pays", required=bool(total))
            with db, db.cursor() as cur:
                cur.execute(
                    "INSERT INTO brand_plan VALUES (%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (month,brand_id) DO NOTHING RETURNING brand_id",
                    (month, brand, brand_id, total, Json(counts), low, high),
                )
                if cur.fetchone() is None:
                    unresolved.append(brand)
                    continue
        for country_id, (country, size) in counts.items():
            if not countries or country.upper() in countries:
                plan_country(
                    db,
                    (month, brand_id, country_id),
                    brand,
                    country,
                    size,
                    (low, high),
                    threshold,
                    probe,
                )
    with db, db.cursor() as cur:
        cur.execute(
            "SELECT count(*), coalesce(sum(expected),0) FROM brand_plan WHERE month=%s",
            (month,),
        )
        measured, total = cur.fetchone()
    print(
        json.dumps(
            {
                "month": str(month),
                "target_brands": len(targets),
                "measured_brands": measured,
                "brand_expected": total,
                "site_expected": int(context(root_tree)["nb_results"]),
                "unresolved": unresolved,
            }
        ),
        file=sys.stderr,
    )
    return "partial_brand_plan" if unresolved else "planned"


CHECKPOINT = """UPDATE segment SET status=%s,cursor_page=%s,previous_ids=%s,page_offset=%s,last_run=%s,previous_hash=%s
                WHERE month=%s AND brand_id=%s AND country_id=%s AND year_min IS NOT DISTINCT FROM %s AND year_max IS NOT DISTINCT FROM %s AND model_id IS NOT DISTINCT FROM %s"""


def collect(db, root_tree, request, run, budget, priority=None):
    from psycopg2.extras import RealDictCursor

    import storage
    from parser import NextPage, parse

    volumes = facets(root_tree, "id_pays", required=False)
    ranked = [
        country.upper()
        for country, _ in sorted(volumes.values(), key=lambda item: -item[1])
    ]
    if priority is None:
        priority = PRIORITY
    else:
        missing = set(priority).difference(ranked)
        if missing:
            with db, db.cursor() as cur:
                cur.execute(
                    "SELECT DISTINCT upper(country) FROM segment WHERE month="
                    + storage.MONTH
                )
                if missing.difference(country for (country,) in cur):
                    raise ValueError("unknown_country")
    country_order = list(dict.fromkeys([*priority, *ranked]))
    run_ids: set[str] = set()
    while budget:
        with db, db.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                next_segment_sql(),
                (country_order,),
            )
            segment = cur.fetchone()
        if not segment:
            return "complete"
        s = segment
        brand, country = s["brand_id"], s["country_id"]
        lo, hi = s["year_min"], s["year_max"]
        page = s["cursor_page"]
        url = ROOT + f"segment-{brand}-{country}-{lo or 0}-{hi or 0}.html"
        if s["model_id"] is not None:
            url = url[:-5] + f"-model-{s['model_id']}.html"
        if page > 1:
            url += f"?page={page}"
        form = filtered(
            root_tree,
            brand,
            country,
            (lo, hi) if lo is not None else None,
            page,
            s["model_id"],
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
            s["model_id"],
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
