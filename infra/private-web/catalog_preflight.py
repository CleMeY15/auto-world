"""Check normal availability of the private session, reader and rendered catalogue."""
import http.client
import json
import re
import socket
import sys
import time
import unicodedata
from html.parser import HTMLParser
from urllib.parse import unquote

LEBONCOIN = "autoworld/leboncoin"
PARKING = "autoworld/leparking"


class UnixConnection(http.client.HTTPConnection):
    def __init__(self, path, host):
        super().__init__(host, timeout=8)
        self.socket_path = path

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(self.socket_path)


def get(socket_path, host, path, headers=None):
    connection = UnixConnection(socket_path, host)
    try:
        connection.request("GET", path, headers=headers or {})
        response = connection.getresponse()
        body = response.read(1_048_577)
        if len(body) > 1_048_576:
            raise ValueError("response too large")
        return response.status, body
    finally:
        connection.close()


class CataloguePage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.datasets = set()
        self.has_logout = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "data-catalog-dataset" in attrs:
            self.datasets.add(attrs["data-catalog-dataset"])
        if tag == "a" and attrs.get("href") == "/acces/deconnexion":
            self.has_logout = True


def valid_parking_row(row):
    if not isinstance(row, dict):
        return False
    identifier = row.get("source_listing_id")
    if not isinstance(identifier, str) or not re.fullmatch(r"lp-[A-Z0-9]{8}", identifier):
        return False
    url = row.get("detail_url")
    prefix = "https://www.leparking.fr/voiture-occasion-detail/"
    if not isinstance(url, str) or not url.startswith(prefix) or ".." in url:
        return False
    parts = url[len(prefix):].split("/")
    if len(parts) < 2 or parts.pop() != identifier[3:] + ".html":
        return False
    for part in parts:
        if not part or part == "." or not all(
            unicodedata.category(char)[0] in "LMN" or char in "._~!$&'()*+,=:@%;-" for char in part
        ):
            return False
        if re.search(r"[%](?![0-9a-f]{2})|%2e", part, re.I):
            return False
        try:
            decoded = unquote(part, errors="strict")
        except UnicodeDecodeError:
            return False
        if not decoded.isprintable() or re.search(r"[/\\?#%]", decoded) or re.search(r"[\s?#\\]", part):
            return False
    return True


def hidden_leboncoin(status, body):
    if status == 404:
        return not body or json.loads(body) == {"error": "not_found"}
    if status != 200:
        return False
    payload = json.loads(body)
    return (isinstance(payload, dict) and payload.get("dataset") == LEBONCOIN
            and payload.get("items") == [] and payload.get("next_cursor") is None
            and payload.keys() <= {"dataset", "items", "next_cursor", "brands", "modelsByBrand", "filterOptions"}
            and all(not payload.get(key) for key in ("brands", "modelsByBrand", "filterOptions")))


def ready(auth_socket, reader_socket, product_socket):
    status, _ = get(auth_socket, "autofind.tech", "/session-check", {"X-Original-URI": "/catalogue"})
    if status != 401:
        return False
    status, page = get(product_socket, "127.0.0.1:3130", "/catalogue?limit=1")
    if status != 200:
        return False
    parsed = CataloguePage()
    parsed.feed(page.decode("utf-8"))
    parsed.close()
    if not parsed.has_logout or parsed.datasets not in ({LEBONCOIN}, {PARKING}):
        return False
    status, body = get(reader_socket, "localhost", "/internal/catalog?limit=1")
    if parsed.datasets == {PARKING}:
        if not hidden_leboncoin(status, body):
            return False
        status, body = get(reader_socket, "localhost", "/internal/leparking?limit=1")
        if status != 200:
            return False
        payload = json.loads(body)
        return (isinstance(payload, dict) and payload.get("dataset") == PARKING
                and isinstance(payload.get("items"), list) and len(payload["items"]) <= 1
                and all(valid_parking_row(row) for row in payload["items"]))
    if status != 200:
        return False
    payload = json.loads(body)
    if not isinstance(payload, dict) or payload.get("dataset") != "autoworld/leboncoin":
        return False
    items = payload.get("items")
    if not isinstance(items, list) or len(items) > 1:
        return False
    for item in items:
        if not isinstance(item, dict) or item.get("source_label") != "Leboncoin":
            return False
        identifier = item.get("source_listing_id")
        if not isinstance(identifier, str) or not re.fullmatch(r"[1-9][0-9]{0,19}", identifier):
            return False
    return True



if __name__ == "__main__":
    for attempt in range(10):
        try:
            if ready("/run/aw-private-auth/auth.sock", "/run/aw-private-catalog/reader.sock",
                     "/run/aw-private-product/web.sock"):
                sys.exit(0)
        except (OSError, ValueError, http.client.HTTPException):
            pass
        if attempt < 9:
            time.sleep(1)
    sys.exit("Le contrôle de session, le lecteur PostgreSQL ou la page du catalogue est indisponible.")
