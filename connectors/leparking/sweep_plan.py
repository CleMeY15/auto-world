"""Partition public reload forms until each verified leaf fits in 80 pages."""

import hashlib
import json
from uuid import UUID

from segments import PRIORITY, context, facets, filter_fields, year_windows

THRESHOLD = 1800


def key(spec):
    return str(
        UUID(
            bytes=hashlib.sha256(json.dumps(spec, sort_keys=True).encode()).digest()[
                :16
            ]
        )
    )


def priority(label):
    return PRIORITY.index(label.upper()) if label.upper() in PRIORITY else len(PRIORITY)


def form_for(seed_fields, spec, page):
    form = filter_fields(
        seed_fields,
        spec["brand"],
        spec.get("country"),
        spec.get("years"),
        page,
        spec.get("model"),
    )
    ctx, tabs = (json.loads(form[name]) for name in ("ajax", "tab"))
    ctx["cur_trie"] = "date"
    for slider in ("prix", "km"):
        if slider in spec:
            lo, hi = spec[slider]
            ctx["sliders"][slider].update(cur_min=str(lo), cur_max=str(hi))
    tabs[ctx["tab_id"]].update(cur_trie="date", sliders=ctx["sliders"])
    return dict(form, ajax=json.dumps(ctx), tab=json.dumps(tabs))


def verify(tree, form):
    from segments import bound, check_filter

    count = check_filter(tree, form)
    actual = context(tree)
    sent = json.loads(form["ajax"])
    if actual.get("cur_trie") != "date":
        raise ValueError("sort_mismatch")
    for name in ("prix", "km"):
        for edge in ("cur_min", "cur_max"):
            if bound(actual["sliders"].get(name, {}).get(edge)) != bound(
                sent["sliders"].get(name, {}).get(edge)
            ):
                raise ValueError("filter_mismatch")
    return count


def children(tree, spec, total, rank, models, threshold=THRESHOLD, existing=()):
    """Return mutually exclusive children, or scan this leaf up to the source cap."""
    if not spec.get("country"):
        countries = facets(tree, "id_pays", required=False)
        if countries and sum(n for _, n in countries.values()) == total:
            return [
                (dict(spec, country=k), priority(label), n)
                for k, (label, n) in countries.items()
                if n
            ]
    if total <= threshold:
        return []
    sliders = context(tree)["sliders"]
    for field, slider in (
        ("years", "millesime"),
        ("model", None),
        ("prix", "prix"),
        ("km", "km"),
    ):
        if field == "model":
            if field not in spec:
                values = facets(tree, "id_modele", required=False)
                # TASK-0216 supplies missing public IDs. Probe those children and
                # reconcile measured counts before declaring the parent covered.
                complete = sum(n for _, n in values.values()) == total
                ids = set(values) if complete else set(values) | models
                if ids and (
                    sum(n for _, n in values.values()) == total or models - set(values)
                ):
                    return [
                        (dict(spec, model=k), rank, values.get(k, ("", 0))[1])
                        for k in sorted(ids)
                    ]
        elif slider in sliders:
            low, high = map(
                int, spec.get(field, (sliders[slider]["min"], sliders[slider]["max"]))
            )
            if field == "years" and field not in spec and low < high:
                windows = list(year_windows(low, high, existing))
                if len(windows) > 1:
                    return [
                        (dict(spec, years=[lo, hi]), rank, total // len(windows))
                        for lo, hi in windows
                    ]
            if low < high:
                mid = (low + high) // 2
                return [
                    (dict(spec, **{field: bounds}), rank, total // 2)
                    for bounds in ([low, mid], [mid + 1, high])
                ]
    return []
