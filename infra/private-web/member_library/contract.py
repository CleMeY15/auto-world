"""Canonical URLSearchParams representation of the catalogue's applied filters."""
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import parse_qsl, urlencode

OPTIONS = ("fuel", "gearbox", "body", "color", "upholstery")
FLAGS = ("hasPrice", "hasPhotos", "firstOwner", "inspectionValid", "serviceBook")
LIMITS = {"priceMin": (0, 90071992547409), "priceMax": (0, 90071992547409),
          "yearMin": (1886, 9999), "yearMax": (1886, 9999),
          "kmMin": (0, 9007199254740991), "kmMax": (0, 9007199254740991),
          "doors": (1, 9), "seatsMin": (1, 9), "seatsMax": (1, 9)}
COUNTRIES = frozenset(json.loads(Path(__file__).with_name("countries.json").read_text()))
ORDER = ("source", "sort", "q", "pays", "brand", "model", *OPTIONS, *FLAGS, *LIMITS)


def trimmed(value):
    # ECMAScript WhiteSpace and LineTerminator.
    return value.strip(" \t\n\v\f\r\xa0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff")


def name_valid(value):
    return (isinstance(value, str) and value == trimmed(value)
            and all(unicodedata.category(c) not in {"Cf", "Cc"} for c in value)
            and 0 < len(value.encode("utf-16-le", errors="surrogatepass")) <= 80)


def criteria_valid(value):
    if not isinstance(value, str) or not value.isascii() or not 0 < len(value) <= 12000:
        return False
    pairs = parse_qsl(value, keep_blank_values=True)
    fields = dict(pairs)
    countries = [v for k, v in pairs if k == "pays"]
    if countries != sorted(set(countries)) or not COUNTRIES.issuperset(countries):
        return False
    keys = [key for key, _ in pairs]
    if len(fields) < 2 or fields.get("source") != "leparking" or set(fields).difference(ORDER):
        return False
    if keys != sorted(keys, key=ORDER.index) or len(keys) != len(fields) + max(0, len(countries) - 1):
        return False
    if urlencode(pairs, safe="*").replace("~", "%7E") != value:
        return False
    for key, raw in pairs:
        if not raw:
            return False
        if key == "q":
            if re.search(r"[\u202a-\u202e\u2066-\u2069]", raw) or len(raw) > 80 or raw != trimmed(raw) or any(unicodedata.category(c) == "Cc" for c in raw):
                return False
        elif key in ("source", "pays"):
            continue
        elif key == "sort":
            if not re.fullmatch(r"(price|km|year|observed)-(asc|desc)", raw):
                return False
        elif key in FLAGS:
            if raw != "1":
                return False
        elif key in LIMITS:
            lo, hi = LIMITS[key]
            if not re.fullmatch(r"0|[1-9][0-9]{0,15}", raw) or not lo <= int(raw) <= hi:
                return False
        elif key in ("brand", "model"):
            if len(raw) > 100 or any(unicodedata.category(c).startswith("C") or c in "<>" for c in raw):
                return False
        else:
            if len(raw) > 50 or not raw[0].isalnum() or any(not c.isalnum() and c not in " .&-!+×’'(),/" for c in raw):
                return False
    if "model" in fields and "brand" not in fields:
        return False
    return all(int(fields[k+"Min"]) <= int(fields[k+"Max"]) for k in ("year", "price", "km", "seats")
               if k+"Min" in fields and k+"Max" in fields)


def listing_id(value):
    return isinstance(value, str) and bool(re.fullmatch(r"lp-[A-Z0-9]{8}", value))


def stored_criteria_valid(value):
    # Earlier clients could save the implicit source. Keep that row readable and removable.
    return value == "source=leparking" or criteria_valid(value)


def command_valid(data):
    if type(data) is not dict or type(data.get("revision")) is not int or not 0 <= data["revision"] < 2**53-1:
        return False
    op = data.get("op")
    if op in ("addFavorite", "removeFavorite"):
        return set(data) == {"op", "revision", "id"} and listing_id(data["id"])
    keys = {"op", "revision", "criteria"}
    if op == "addSearch":
        keys.add("name")
        if not name_valid(data.get("name")):
            return False
    elif op == "removeSearch":
        return set(data) == keys and stored_criteria_valid(data["criteria"])
    else:
        return False
    return set(data) == keys and criteria_valid(data["criteria"])


def document_valid(document):
    if not isinstance(document, dict) or set(document) != {"favorites", "searches"}:
        return False
    ids, searches = document["favorites"], document["searches"]
    if not isinstance(ids, list) or len(ids) > 12 or not all(listing_id(key) for key in ids):
        return False
    if len(set(ids)) != len(ids) or not isinstance(searches, list) or len(searches) > 8:
        return False
    seen = set()
    for row in searches:
        if not isinstance(row, dict) or set(row) != {"name", "criteria"} or not name_valid(row["name"]):
            return False
        if not stored_criteria_valid(row["criteria"]) or row["criteria"] in seen:
            return False
        seen.add(row["criteria"])
    return True
