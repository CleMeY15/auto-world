"""Authenticated AutoFindex site's internal PostgreSQL reader, served over a Unix socket."""
import json
import logging
import os
import re
from time import monotonic
import subprocess
import unicodedata
from contextlib import closing
from decimal import Decimal
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import parse_qsl

import psycopg2
from psycopg2.extras import RealDictCursor


ROOT = Path(__file__).resolve().parents[2]
GRANT_CHECK = ROOT / "packages/source-registry/bin/catalog-publication-grant.mjs"
PROJECTION = ROOT / "connectors/leboncoin-spike/rust-export/catalog_page.sql"
VEHICLE_VOCABULARY = PROJECTION.with_name("vehicle_labels_v2.json").read_text(encoding="utf-8")
VEHICLE_MODELS = json.loads(VEHICLE_VOCABULARY)
BRANDS = sorted(VEHICLE_MODELS)
FILTER_OPTIONS = {
    "fuel": ["Essence", "Diesel", "Électrique", "Hybride", "Hybride rechargeable", "GPL", "Bioéthanol", "GNV", "Hydrogène", "Autre"],
    "gearbox": ["Manuelle", "Automatique", "Semi-automatique"],
    "body": ["Berline", "Citadine", "Break", "SUV, 4x4 et pick-up", "Coupé", "Cabriolet", "Monospace",
             "Minibus", "Utilitaire", "Autre"],
    "color": ["Argent", "Beige", "Blanc", "Bleu", "Bordeaux", "Gris", "Jaune", "Marron", "Noir", "Orange",
              "Rose", "Rouge", "Vert", "Violet", "Autre"],
    "upholstery": ["Tissu", "Tout cuir", "Cuir partiel", "Alcantara", "Velours", "Similicuir", "Autre"],
}
CANONICAL_OPTIONS = {field: {label.lower(): label for label in choices} for field, choices in FILTER_OPTIONS.items()}
DOM_OPTIONS = {key: dict(labels) for key, labels in CANONICAL_OPTIONS.items()}
DOM_OPTIONS["body"]["4x4, suv, crossover & pick-up"] = "SUV, 4x4 et pick-up"
DOM_OPTIONS["fuel"].update({"electrique": "Électrique", "gazole": "Diesel"})
DOM_LABELS = {"fuel": "Énergie", "gearbox": "Boîte de vitesse", "vehicle_type": "Type de véhicule",
              "vehicule_color": "Couleur", "vehicle_upholstery": "Sellerie", "doors": "Nombre de portes",
              "seats": "Nombre de place(s)", "vehicle_history": "Historique du véhicule",
              "vehicle_maintenance": "Entretien du véhicule", "vehicle_technical_inspection_valid": "Contrôle technique valide"}
FEATURE_VOCABULARY = {"dom_options": json.dumps(DOM_OPTIONS), "dom_labels": json.dumps(DOM_LABELS),
                      "filter_options": json.dumps(FILTER_OPTIONS)}
EQUIPMENT_FLAGS = ("firstOwner", "inspectionValid", "serviceBook")
MAX_SAFE_INTEGER = 9_007_199_254_740_991
BOUNDS = {
    "priceMin": (0, MAX_SAFE_INTEGER // 100), "priceMax": (0, MAX_SAFE_INTEGER // 100),
    "yearMin": (1886, 9999), "yearMax": (1886, 9999),
    "kmMin": (0, MAX_SAFE_INTEGER), "kmMax": (0, MAX_SAFE_INTEGER),
    "seatsMin": (1, 9), "seatsMax": (1, 9),
}
SORT_FIELDS = {"price": "price_amount_minor", "year": "year", "km": "mileage_km", "observed": "observed_at"}
SORTS = {f"{field}-{direction}" for field in SORT_FIELDS for direction in ("asc", "desc")} | {"default"}
EPOCH = datetime(1970, 1, 1, tzinfo=timezone.utc)
LIST_PARAMS = {"sort", "after", "limit", "q", "brand", "model", "hasPrice", "hasPhotos", "doors",
               *BOUNDS, *FILTER_OPTIONS, *EQUIPMENT_FLAGS}
QUERY = PROJECTION.read_text(encoding="utf-8")
SERVICE = "af_rust_export_reader"
DATASET = "autoworld/leboncoin"
LIST = "/internal/catalog"
LISTING_ID = re.compile(r"[1-9][0-9]{0,19}")
PARKING = "/internal/leparking"
PARKING_ID = re.compile(r"lp-[A-Z0-9]{8}")
PARKING_QUERY = Path(__file__).with_name("leparking.sql").read_text(encoding="utf-8")
LOG = logging.getLogger("autofind.private_catalog")


class CatalogUnavailable(Exception):
    pass


def publication_grant():
    registry = os.environ.get("AUTOFIND_SOURCE_REGISTRY", "")
    admission = "/etc/aw-private-web/catalog-admission.json"
    evidence = os.environ.get("AUTOFIND_CATALOG_EVIDENCE", "")
    if not all(Path(path).is_absolute() for path in (registry, evidence)):
        raise CatalogUnavailable("registry_unconfigured")
    try:
        result = subprocess.run(["node", str(GRANT_CHECK), registry, admission, evidence], capture_output=True,
                                stdin=subprocess.DEVNULL, timeout=2, check=True)
        grant = json.loads(result.stdout)
        return {"valid_from": grant["validFrom"], "valid_until": grant["validUntil"],
                "normalized_seconds": grant["normalizedSeconds"], "media_seconds": grant["mediaSeconds"],
                "dom_batch_ids": grant["domBatchIds"], "export_ids": grant["rustExportSha256"]}
    except (OSError, subprocess.SubprocessError, KeyError, TypeError, ValueError):
        raise CatalogUnavailable("publication_grant_unavailable") from None


def listing(row):
    listing_id = row["source_listing_id"]
    km = row["mileage_km"]
    year = row["year"]
    make = row["brand"] if isinstance(row["brand"], str) and row["brand"] in VEHICLE_MODELS else None
    model = row["model"] if make and row["model"] in VEHICLE_MODELS[make] else None
    features = row.get("vehicle_features") or {}
    return {
        "source_listing_id": listing_id,
        "source_url": "https://www.leboncoin.fr/ad/voitures/" + listing_id,
        "source_label": "Leboncoin",
        "observed_at": row["record_at"].astimezone(timezone.utc).isoformat(),
        "observed_at_kind": row["record_time_kind"],
        "brand": make,
        "model": model,
        "year": year if type(year) is int and 1886 <= year <= 9999 else None,
        "mileage_km": km if type(km) is int and 0 <= km <= MAX_SAFE_INTEGER else None,
        "price_amount_minor": row["price_amount_minor"],
        "price_currency": "EUR" if row["price_amount_minor"] is not None else None,
        "images": row["photo_references"],
        **{key: features.get(key) if features.get(key) in options else None for key, options in FILTER_OPTIONS.items()},
        **{key: features[key] if type(features.get(key)) is int and 1 <= features[key] <= 9 else None
           for key in ("doors", "seats")},
        **{key: features[key] if type(features.get(key)) is bool else None for key in EQUIPMENT_FLAGS},
    }


def filter_label(value, punctuation=" .&!+-/,’'()×"):
    if value and (len(value) > 50 or not value[0].isalnum()
                  or any(not c.isalnum() and c not in punctuation for c in value)):
        raise ValueError
    return value


def flag_enabled(params, key):
    value = params.get(key, "")
    if value not in ("", "1"):
        raise ValueError
    return value == "1"


def page_position(sort, after, id_pattern=LISTING_ID):
    if sort not in SORTS:
        raise ValueError
    field, _, direction = sort.partition("-")
    sign = -1 if direction == "desc" else 1
    listing_id = ""
    rank = None
    if after is not None:
        if sort == "default":
            listing_id = after
            rank = 0
        else:
            cursor_sort, value, listing_id = after.split("~")
            if cursor_sort != sort or not re.fullmatch(r"x|-?[0-9]{1,20}", value):
                raise ValueError
            rank = None if value == "x" else sign * int(value)
        if not id_pattern.fullmatch(listing_id):
            raise ValueError
    return {"sort_field": field, "sort_sign": sign, "after_id": listing_id, "after_rank": rank}


def page_cursor(sort, row):
    listing_id = row["source_listing_id"]
    if sort == "default":
        return listing_id
    field = SORT_FIELDS[sort.partition("-")[0]]
    value = row[field]
    if field == "observed_at":
        value = (datetime.fromisoformat(value) - EPOCH) // timedelta(microseconds=1)
    return f"{sort}~{value if value is not None else 'x'}~{listing_id}"


def filter_params(params, id_pattern=LISTING_ID):
    brand = filter_label(params.get("brand", ""), " .&-")
    model = filter_label(params.get("model", ""))
    if model and not brand:
        raise ValueError
    filters = {**page_position(params.get("sort", "default"), params.get("after"), id_pattern),
               "brand": brand, "model": model, "hasPrice": flag_enabled(params, "hasPrice"),
               "hasPhotos": flag_enabled(params, "hasPhotos")}
    required_features = {}
    for key, canonical in CANONICAL_OPTIONS.items():
        value = filter_label(params.get(key, ""))
        if value:
            required_features[key] = canonical.get(value.lower(), value)
    doors = params.get("doors", "")
    if doors:
        if not re.fullmatch("[1-9]", doors):
            raise ValueError
        required_features["doors"] = int(doors)
    for key in EQUIPMENT_FLAGS:
        if flag_enabled(params, key):
            required_features[key] = True
    filters["required_features"] = json.dumps(required_features)
    for key, (minimum, maximum) in BOUNDS.items():
        raw = params.get(key, "")
        if not raw:
            filters[key] = None
            continue
        if not re.fullmatch(r"[0-9]{1,16}", raw) or not minimum <= int(raw) <= maximum:
            raise ValueError
        filters[key] = int(raw)
    for low, high in (("priceMin", "priceMax"), ("yearMin", "yearMax"), ("kmMin", "kmMax"), ("seatsMin", "seatsMax")):
        if filters[low] is not None and filters[high] is not None and filters[low] > filters[high]:
            raise ValueError
    return filters


def fold_search(text):
    normalized = unicodedata.normalize("NFKD", text).replace("‐", "-")
    return "".join(c for c in normalized if not unicodedata.category(c).startswith("M")).lower()


# Exact model terms such as e-208 and MX-5 keep their meaningful hyphen.
HYPHENATED_MODEL_TERMS = {
    word for models in VEHICLE_MODELS.values() for model in models
    for word in fold_search(model).split() if "-" in word
}


def search_patterns(search):
    if not search:
        return []
    words = []
    for part in re.findall(r"[^\W_]+(?:-[^\W_]+)*", fold_search(search)):
        if part in HYPHENATED_MODEL_TERMS:
            words.append(part)
        else:
            words.extend(part.split("-"))
    # No LIKE metacharacters are accepted. NULL makes punctuation-only input match no row.
    return [f"%{word}%" for word in dict.fromkeys(words)] or None


HISTORY = PROJECTION.with_name("catalog_history.sql")


def history_enabled():
    return os.environ.get("AUTOFIND_OFFER_PRICE_HISTORY") == "1" and HISTORY.is_file()


def history_ready(cursor):
    cursor.execute("""SELECT EXISTS (SELECT 1 FROM pg_trigger t
          WHERE t.tgrelid = to_regclass('aw_acquisition_trial.rust_exports')
            AND t.tgname = 'guard_rust_vehicle_evidence' AND NOT t.tgisinternal
            AND t.tgenabled IN ('O', 'A') AND t.tgtype = 23 AND t.tgqual IS NULL
            AND t.tgfoid = to_regprocedure('aw_acquisition_trial.guard_rust_vehicle_evidence()')
            AND obj_description(t.oid, 'pg_trigger') = 'autofind-private-rust-features/v1'
            AND obj_description(t.tgfoid, 'pg_proc') = 'autofind-private-rust-features/v1'
            AND obj_description(to_regprocedure('aw_acquisition_trial.valid_rust_vehicle_evidence(bytea,jsonb)'),
                                'pg_proc') = 'autofind-private-rust-features/v1') AND count(*) = 2 AND bool_and(has_table_privilege(oid, 'SELECT')
                         AND obj_description(oid, 'pg_class') IS NOT DISTINCT FROM 'autofind-offer-price-history/v1') AS ready
                      FROM pg_class WHERE relnamespace = 'aw_acquisition_trial'::regnamespace
                        AND relkind = 'v' AND relname IN ('catalog_dom_price_history', 'catalog_rust_price_history')""")
    return cursor.fetchone()["ready"] is True


def control_version():
    # The protected control files are published by atomic rename. Detect a changed
    # revision even when two revisions yield the same lots and time bounds.
    try:
        paths = (os.environ["AUTOFIND_SOURCE_REGISTRY"], "/etc/aw-private-web/catalog-admission.json",
                 os.environ["AUTOFIND_CATALOG_EVIDENCE"])
        return tuple((st.st_dev, st.st_ino, st.st_ctime_ns) for st in map(os.stat, paths))
    except (OSError, KeyError):
        raise CatalogUnavailable("history_controls_unavailable") from None


def read_history(cursor, grant, primary):
    cursor.execute(HISTORY.read_text(encoding="utf-8"), {**grant, "listing_id": primary["source_listing_id"],
                   "primary_at": primary["record_at"], "primary_kind": primary["record_time_kind"]})
    rows = cursor.fetchall()
    if not rows or rows[0]["primary_deadline"] is None:
        raise CatalogUnavailable("history_primary_unconfirmed")
    primary_price_verified = any(
            row["record_at"] == primary["record_at"] and row["kind"] == primary["record_time_kind"]
            and row["cents"] is not None and row["cents"] == primary["price_amount_minor"] for row in rows)
    # The 51st row supports the truncation claim, so its deadline also bounds the response.
    deadline = min(rows[0]["primary_deadline"], *(row["deadline"] for row in rows))
    def utc(value):
        return value.astimezone(timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")
    return {"id": primary["source_listing_id"], "expiresAt": utc(deadline), "truncated": len(rows) > 50,
            "primaryPriceVerified": primary_price_verified,
            "records": [{"at": utc(row["record_at"]), "dateKind": row["kind"], "cents": row["cents"]}
                        for row in rows[:50]]}


def query_listings(grant, listing_id, count, search, filters, *, history=False):
    try:
        with closing(psycopg2.connect(service=SERVICE, connect_timeout=3,
                                      application_name="autofind-private-catalog")) as connection:
            connection.set_session(readonly=True, isolation_level="REPEATABLE READ")
            with connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("SET LOCAL search_path = pg_catalog")
                cursor.execute("SET LOCAL statement_timeout = '3500ms'")
                cursor.execute("SET LOCAL lock_timeout = '1s'")
                cursor.execute("SELECT current_database() AS database, current_user AS role")
                identity = cursor.fetchone()
                if identity["database"] != "autoworld" or identity["role"] != SERVICE:
                    raise CatalogUnavailable("unexpected_database_identity")
                cursor.execute(QUERY, {**grant, **filters, **FEATURE_VOCABULARY, "listing_id": listing_id, "page_size": count,
                                       "search_patterns": search_patterns(search), "vehicle_vocabulary": VEHICLE_VOCABULARY})
                rows = cursor.fetchall()
                if listing_id and rows and history_enabled() and history_ready(cursor):
                    if history:
                        return [read_history(cursor, grant, rows[0])]
                    return [{**listing(rows[0]), "offer_price_history": True}]
                return [] if history else [listing(row) for row in rows]
    except (psycopg2.Error, OSError):
        raise CatalogUnavailable("postgres_unavailable") from None


_parking_cache = None
PARKING_LABELS = {"electrique": "Électrique", "ethanol": "Éthanol", "citroen": "Citroën",
                  "gpl": "GPL", "gnv": "GNV", "bmw": "BMW", "suv": "SUV"}


def parking_choices(grant):
    rows = query_rows("""SELECT facet, brand, value, display FROM aw_leparking.catalog_choices
        WHERE now() < %(valid_until)s::timestamptz AND last_seen BETWEEN %(valid_from)s::timestamptz AND now()
          AND last_seen >= now() - %(seconds)s * interval '1 second' ORDER BY facet, value""", grant, timeout_ms=1000)
    models = {}
    options = {key: [] for key in FILTER_OPTIONS}
    brand_labels = {}
    for row in rows:
        facet, brand, value = row["facet"], row["brand"], row["value"]
        display = row["display"].strip()
        if not display:
            continue
        label = PARKING_LABELS.get(value, display if facet == "model" or not display.isupper() else display.capitalize())
        brand = brand_labels.get(brand, "")
        try:
            filter_label(label, " .&-" if facet == "brand" else " .&!+-/,’'()")
            filter_label(brand, " .&-")
        except ValueError:
            continue
        if facet == "brand":
            brand_labels[value] = label
            models[label] = []
        elif facet == "model":
            if brand:
                models[brand].append(label)
        else:
            options[facet].append(label)
    return sorted(models), models, options


def parking_grant():
    global _parking_cache
    try:
        if _parking_cache and monotonic() < _parking_cache[0]:
            grant = _parking_cache[1]
        else:
            result = subprocess.run(["node", str(GRANT_CHECK.with_name("leparking-catalog-grant.mjs"))],
                                    capture_output=True, stdin=subprocess.DEVNULL, timeout=2, check=True)
            grant = json.loads(result.stdout)
        now = datetime.now(timezone.utc)
        if not (datetime.fromisoformat(grant["valid_from"]) <= now < datetime.fromisoformat(grant["valid_until"])
                and type(grant["seconds"]) is int and grant["seconds"] > 0):
            raise ValueError
        if not _parking_cache or grant is not _parking_cache[1]:
            _parking_cache = (monotonic() + 30, grant)
        return grant
    except (KeyError, TypeError, OSError, ValueError, subprocess.SubprocessError):
        _parking_cache = None
        raise CatalogUnavailable("leparking_publication_unavailable") from None


def parking_statement(listing_id, count, search, filters, grant, presence=False):
    args = {**filters, **grant, "listing_id": listing_id.removeprefix("lp-"), "page_size": count,
            "after_id": filters["after_id"].removeprefix("lp-"), "search_patterns": search_patterns(search)}
    column = {"default": "", "price": "price_eur", "km": "mileage_km", "year": "year",
              "observed": "last_seen"}[filters["sort_field"]]
    sign = filters["sort_sign"]
    order = ("ORDER BY " + (column + (" DESC" if sign < 0 else " ASC") + " NULLS LAST, " if column else "") + "id")
    cursor = "TRUE"
    if args["after_id"]:
        cursor = "id > %(after_id)s"
        if column:
            value = filters["after_rank"]
            if value is None:
                cursor = f"{column} IS NULL AND " + cursor
            else:
                value *= sign
                if column == "last_seen":
                    try:
                        value = EPOCH + timedelta(microseconds=value)
                    except OverflowError as exc:
                        raise ValueError("invalid_observed_cursor") from exc
                elif column == "price_eur":
                    value = Decimal(value) / 100
                args["position"] = value
                op = "<" if sign < 0 else ">"
                cursor = f"{column} {op} %(position)s OR {column} IS NULL OR ({column} = %(position)s AND {cursor})"
    features = []
    for key, value in json.loads(filters["required_features"]).items():
        if key not in ("fuel", "gearbox", "color", "body"):
            features.append("AND FALSE")
            continue
        field = "category" if key == "body" else key
        features.append(f"AND {field}_key = %({key})s")
        args[key] = fold_search(value)
    args.update(brand=fold_search(filters["brand"]), model=fold_search(filters["model"]))
    patterns = args.pop("search_patterns")
    search_sql = "AND FALSE" if patterns is None else ""
    for index, pattern in enumerate(patterns or []):
        key = f"word_{index}"
        search_sql += f" AND search_text LIKE %({key})s"
        args[key] = pattern
    projection = "SELECT TRUE AS present FROM page" if presence else f"SELECT * FROM page {order}"
    sql = PARKING_QUERY.replace("{features}", " ".join(features)).replace("{search}", search_sql)
    return sql.replace("{cursor}", cursor).replace("{order}", "" if presence else order).replace("{projection}", projection), args


def parking_rows(listing_id, count, search, filters):
    rows = query_rows(*parking_statement(listing_id, count, search, filters, parking_grant()), timeout_ms=1000)
    for row in rows:
        row["source_listing_id"] = "lp-" + row.pop("id")
        row["observed_at"] = row.pop("last_seen").astimezone(timezone.utc).isoformat()
        if row["first_seen"] is not None:
            row["first_seen"] = row["first_seen"].astimezone(timezone.utc).isoformat()
        del row["price_eur"], row["has_photos"]
    return rows


def query_rows(sql, args, timeout_ms=3500):
    try:
        with closing(psycopg2.connect(service=SERVICE, connect_timeout=3,
                                      application_name="autofind-private-catalog")) as connection:
            connection.set_session(readonly=True, isolation_level="REPEATABLE READ")
            with connection, connection.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute("SET LOCAL search_path = pg_catalog")
                cursor.execute("SET LOCAL statement_timeout = %s", (timeout_ms,))
                cursor.execute("SET LOCAL lock_timeout = '1s'")
                cursor.execute("SELECT current_database() AS database, current_user AS role")
                identity = cursor.fetchone()
                if identity["database"] != "autoworld" or identity["role"] != SERVICE:
                    raise CatalogUnavailable("unexpected_database_identity")
                cursor.execute(sql, args)
                return cursor.fetchall()
    except psycopg2.Error:
        raise CatalogUnavailable("postgres_unavailable") from None


def read(path, query):
    listing_id = ""
    limit = 20
    search = ""
    params = {}
    history = path.endswith("/price-history")
    if history:
        path = path.removesuffix("/price-history")
        if not history_enabled() or not path.startswith(LIST + "/"):
            return "404 Not Found", {"error": "not_found"}
    parking = path == PARKING or path.startswith(PARKING + "/")
    endpoint = PARKING if parking else LIST
    pattern = PARKING_ID if parking else LISTING_ID
    if path == PARKING + "/presence" and not query:
        rows = query_rows(*parking_statement("", 1, "", filter_params({}), parking_grant(), presence=True), timeout_ms=100)
        return "200 OK", {"present": bool(rows)}
    if path == endpoint:
        try:
            pairs = parse_qsl(query, strict_parsing=True, max_num_fields=len(LIST_PARAMS), keep_blank_values=True)
            params = dict(pairs)
            if len(pairs) != len(params) or params.keys() - LIST_PARAMS:
                raise ValueError
            search = params.get("q", "")
            if len(search) > 80 or any(not c.isprintable() for c in search):
                raise ValueError
            search = search.strip()
            if "limit" in params:
                if not re.fullmatch(r"(?:[1-9][0-9]?|100)", params["limit"]):
                    raise ValueError
                limit = int(params["limit"])
        except ValueError:
            return "400 Bad Request", {"error": "invalid_query"}
    elif path.startswith(endpoint + "/") and pattern.fullmatch(path[len(endpoint) + 1:]) and not query:
        listing_id = path[len(endpoint) + 1:]
    else:
        return "404 Not Found", {"error": "not_found"}

    try:
        filters = filter_params(params, pattern)
    except ValueError:
        return "400 Bad Request", {"error": "invalid_query"}
    if history:
        version = control_version()
        grant = publication_grant()
        rows = query_listings(grant, listing_id, 1, "", filters, history=True)
        if publication_grant() != grant or control_version() != version:
            raise CatalogUnavailable("history_grant_changed")
        if rows and datetime.fromisoformat(rows[0]["expiresAt"]) <= datetime.now(timezone.utc):
            raise CatalogUnavailable("history_expired")
        return ("200 OK", rows[0]) if rows else ("404 Not Found", {"error": "not_found"})
    if parking:
        try:
            rows = parking_rows(listing_id, 1 if listing_id else limit + 1, search, filters)
        except ValueError:
            return "400 Bad Request", {"error": "invalid_query"}
    else:
        rows = query_listings(publication_grant(), listing_id, 1 if listing_id else limit + 1, search, filters)
    if listing_id:
        return ("200 OK", rows[0]) if rows else ("404 Not Found", {"error": "not_found"})
    brands, models, options = parking_choices(parking_grant()) if parking else (BRANDS, VEHICLE_MODELS, FILTER_OPTIONS)
    return "200 OK", {"dataset": "autoworld/leparking" if parking else DATASET, "items": rows[:limit], "brands": brands, "modelsByBrand": models,
                      "filterOptions": options,
                      "next_cursor": page_cursor(params.get("sort", "default"), rows[limit - 1]) if len(rows) > limit else None}


def application(environ, start_response):
    if os.environ.get("AUTOFIND_PRIVATE_CATALOG") != "1":
        status, payload = "503 Service Unavailable", {"error": "catalog_unavailable"}
    elif (environ.get("HTTP_HOST") != "localhost"
          or any(key == "HTTP_FORWARDED" or key.startswith("HTTP_X_FORWARDED_") for key in environ)):
        status, payload = "403 Forbidden", {"error": "forbidden"}
    elif environ.get("REQUEST_METHOD") != "GET":
        status, payload = "405 Method Not Allowed", {"error": "method"}
    else:
        try:
            status, payload = read(environ.get("PATH_INFO", ""), environ.get("QUERY_STRING", ""))
        except CatalogUnavailable as exc:
            LOG.warning("%s", exc.args[0])
            status, payload = "503 Service Unavailable", {"error": "catalog_unavailable"}
    body = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8")
    start_response(status, [("Content-Type", "application/json; charset=utf-8"),
                            ("Cache-Control", "private, no-store"), ("Content-Length", str(len(body))),
                            ("X-Content-Type-Options", "nosniff")])
    return [body]
