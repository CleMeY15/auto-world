"""Exercise both private transports over a loopback TLS edge using a temporary Django session."""
import contextlib
import hashlib
from html.parser import HTMLParser
from http.server import BaseHTTPRequestHandler
import os
from pathlib import Path
import shutil
import socket
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from urllib.parse import urlencode

HERE = Path(__file__).resolve().parents[1]
ORIGIN = "https://autofind.tech"
DOCUMENT = "/recette/demo"
SEARCH = "/recette/api/demo/v2/search"
CATALOG = "/recette/api/demo/v2/catalog"
LISTING = "/recette/api/demo/v2/listings/lst_" + "a" * 64
ASSET = "/recette/_next/static/chunks/0htw~bs987abc.js"


class Form(HTMLParser):
    def __init__(self, markup):
        super().__init__()
        self.fields = {}
        self.feed(markup)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "input" and attrs.get("name"):
            self.fields[attrs["name"]] = attrs.get("value")


@contextlib.contextmanager
def running(args, env, ready):
    process = subprocess.Popen(args, env=env, cwd=HERE, stdout=subprocess.DEVNULL)
    try:
        for _ in range(100):
            if process.poll() is not None:
                raise RuntimeError(f"{args[0]} exited during startup")
            if ready.exists():
                break
            time.sleep(.05)
        else:
            raise RuntimeError(f"Missing readiness file {ready.name}")
        yield
    finally:
        if process.poll() is None:
            process.terminate()
        process.wait(timeout=10)


@contextlib.contextmanager
def upstream(path):
    requests = []

    class Record(BaseHTTPRequestHandler):
        def handle_request(self):
            headers = {name.lower(): value for name, value in self.headers.items()}
            body = self.rfile.read(int(headers.get("content-length", "0")))
            requests.append((self.command, self.path, headers, body))
            self.send_response(200)
            self.send_header("Set-Cookie", "test=discard")
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(path.name.encode())

        do_GET = do_POST = do_HEAD = handle_request

        def log_message(self, *_):
            pass

    with socketserver.UnixStreamServer(str(path), Record) as server:
        thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": .02})
        thread.start()
        try:
            yield requests
        finally:
            server.shutdown()
            thread.join()


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class Edge(unittest.TestCase):
    def setUp(self):
        directory = self.enterContext(tempfile.TemporaryDirectory())
        self.tmp = Path(directory)
        self.env = {**os.environ, "PRIVATE_WEB_STATE": directory, "RUNTIME_DIRECTORY": directory,
                    "CREDENTIALS_DIRECTORY": directory, "PYTHONDONTWRITEBYTECODE": "1",
                    "XDG_RUNTIME_DIR": directory, "DJANGO_SETTINGS_MODULE": "settings",
                    "AUTOFIND_PRIVATE_CATALOG": "1", "AUTOFIND_PRIVATE_RECETTE": "1"}
        (self.tmp / "key").write_text("temporary-key-for-an-isolated-test")
        self.run_tool([sys.executable, "-m", "django", "migrate", "--noinput", "--verbosity", "0"])
        self.run_tool([sys.executable, "-c", "import django; django.setup(); "
                       "from django.contrib.auth import get_user_model; "
                       "get_user_model().objects.create_user('invite', password='for-this-test')"])
        self.run_tool(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                       "-subj", "/CN=autofind.tech", "-addext", "subjectAltName=DNS:autofind.tech",
                       "-keyout", "tls-key", "-out", "cert"], cwd=directory, stderr=subprocess.DEVNULL)
        self.product = self.enterContext(upstream(self.tmp / "product.sock"))
        self.recette = self.enterContext(upstream(self.tmp / "recette.sock"))

    def run_tool(self, args, **kwargs):
        return subprocess.run(args, env=self.env, check=True, cwd=kwargs.pop("cwd", HERE), **kwargs)

    def start_auth(self, enabled):
        return running([sys.executable, "-m", "gunicorn", "--bind", f"unix:{self.tmp}/auth.sock",
                        "--log-level", "error", "wsgi_private:application"],
                       {**self.env, "AUTOFIND_PRIVATE_RECETTE": str(int(enabled))}, self.tmp / "auth.sock")

    @contextlib.contextmanager
    def edge(self, enabled, simulate_peers=False):
        # Preserve the production host, Origin and SNI. Only listeners, sockets, logs and TLS files move.
        env = {**self.env, "AUTOFIND_PRIVATE_RECETTE": str(int(enabled))}
        subprocess.run([HERE / "render-edge", "loopback"], check=True, env=env)
        filename = self.tmp / "nginx.conf"
        config = filename.read_text()
        self.port = free_port()
        for before, after in {
            ":18080 ": f":{free_port()} ", ":18443 ": f":{self.port} ",
            "/etc/aw-private-web/fullchain.pem": str(self.tmp / "cert"),
            "syslog:server=unix:/dev/log,tag=aw_private_edge": str(self.tmp / "access.log"),
            **{f"/run/aw-private-{service}/{name}.sock": str(self.tmp / f"{service}.sock")
               for service, name in [("auth", "auth"), ("product", "web"), ("recette", "web")]},
        }.items():
            config = config.replace(before, after)
        if simulate_peers:
            # Only this isolated listener trusts the test client's address fixture.
            config = config.replace("http {", "http {\nset_real_ip_from 127.0.0.1; real_ip_header X-Test-Peer;")
        filename.write_text(config)
        nginx = os.environ.get("PRIVATE_WEB_NGINX") or shutil.which("nginx")
        if not nginx:
            self.fail("A test nginx binary is required (PRIVATE_WEB_NGINX or PATH)")
        with running([nginx, "-p", str(self.tmp), "-c", str(filename)], env, self.tmp / "nginx.pid"):
            yield

    def request(self, path, code, *, method="GET", headers=(), data=None, session=True):
        args = ["curl", "--noproxy", "*", "--silent", "--show-error", "--max-time", "5",
                "--connect-to", f"autofind.tech:443:127.0.0.1:{self.port}", "--cacert", "cert",
                "--dump-header", "headers", "--output", "response-body", "--write-out", "%{response_code}"]
        if session:
            args += ["--cookie", "cookies", "--cookie-jar", "cookies"]
        for header in headers:
            args += ["--header", header]
        if data is not None:
            args += ["--data-binary", data]
        args += ["--head"] if method == "HEAD" else ["--request", method]
        status = self.run_tool([*args, ORIGIN + path], cwd=self.tmp, text=True, capture_output=True)
        self.assertEqual(status.stdout, str(code), (path, method))
        self.headers = (self.tmp / "headers").read_text().lower()
        self.assertIn("no-store", self.headers)
        return (self.tmp / "response-body").read_text()

    def login(self, target):
        form = Form(self.request(target, 401))
        self.assertEqual(form.fields["next"], target)
        data = urlencode({"username": "invite", "password": "for-this-test",
                          "csrfmiddlewaretoken": form.fields["csrfmiddlewaretoken"], "next": target + "#saved"})
        self.request("/acces/connexion", 302, method="POST", headers=["Origin: " + ORIGIN], data=data)
        self.assertIn("location: " + target + "#saved", self.headers)

    def test_reviewed_member_template_digest(self):
        self.assertEqual(hashlib.sha256((HERE / "nginx.conf").read_bytes()).hexdigest(),
                         "23e949be2b91365f6727f37c36cd08bb72e0d8e3b1f9a000f4589e8b7e8a930b")

    def test_request_limits_for_ipv4_and_ipv6_prefixes(self):
        def post(peer, expected):
            self.request("/acces/demande", expected, method="POST",
                         headers=["Origin: " + ORIGIN, "X-Test-Peer: " + peer], session=False)
        with self.start_auth(False), self.edge(False, simulate_peers=True):
            for i in range(7):
                post(f"2001:db8:a00:12::{i+1}", 403)
                post("192.0.2.1", 403)
            post("2001:db8:a00:12:cafe::1", 429)
            post("2001:db8:a00:13::1", 403)
            post("192.0.2.1", 429)
            post("192.0.2.2", 403)

    def test_authenticated_recette_and_both_flag_mismatches(self):
        with self.start_auth(True):
            with self.edge(True):
                for path in [CATALOG, ASSET, "/recette/icon.svg"]:
                    body = self.request(path, 401, session=False)
                    self.assertNotIn("csrfmiddlewaretoken", body)
                body = self.request(SEARCH, 401, method="POST", headers=["Origin: " + ORIGIN], session=False)
                self.assertNotIn("csrfmiddlewaretoken", body)
                self.assertEqual(self.recette, [])
                self.login(DOCUMENT)
                injected = ["Authorization: Bearer for-this-test", "X-Aw-Favorites-Scope: from-client",
                            "X-Aw-Test: from-client", "X-Forwarded-For: 192.0.2.1"]
                for path in [DOCUMENT, CATALOG, LISTING, ASSET, "/recette/icon.svg",
                             "/recette/_next/static/media/autofindex-wordmark.3s925eopq-c3a.webp",
                             "/recette/_next/static/build-1/_buildManifest.js"]:
                    self.assertEqual(self.request(path, 200, headers=injected), "recette.sock")
                    self.assertNotIn("set-cookie:", self.headers)
                    method, target, headers, _ = self.recette[-1]
                    self.assertEqual((method, target, headers["host"]), ("GET", path, "127.0.0.1:3111"))
                    self.assertTrue({"authorization", "cookie", "x-forwarded-for"}.isdisjoint(headers))
                    self.assertFalse(any(name.startswith("x-aw-") for name in headers))
                self.request(ASSET, 200, method="HEAD")
                for path in [SEARCH, "/recette/api/demo/v3/search"]:
                    self.request(path, 200, method="POST", headers=["Origin: " + ORIGIN,
                                 "Content-Type: application/json", "Sec-Fetch-Site: same-origin", *injected], data="{}")
                    method, target, headers, body = self.recette[-1]
                    self.assertEqual((method, target, headers["origin"], body),
                                     ("POST", path, "http://127.0.0.1:3111", b"{}"))
                    self.assertEqual(headers["sec-fetch-site"], "same-origin")
                    self.assertNotIn("cookie", headers)
                count = len(self.recette)
                for origin in [None, "null", "https://outside.invalid", ORIGIN + ":443", "https://AUTOFIND.TECH"]:
                    sent = ["Origin: " + origin] if origin is not None else []
                    self.request(SEARCH, 403, method="POST", headers=sent)
                for path in [DOCUMENT, CATALOG, LISTING, ASSET, "/recette", "/recette/"]:
                    self.request(path, 403, method="POST", headers=["Origin: " + ORIGIN])
                for path in [SEARCH, "/recette", "/recette/", "/recette/catalogue", "/recette/internal/catalog",
                             "/recette/api/demo/search", "/recette/_next/data/build/catalogue.json",
                             "/recette/api/demo/v2/listings/42", "/recette/demo/rapports/" + LISTING.rsplit("/", 1)[1] + "/b2-parcours"]:
                    self.request(path, 403)
                self.request("/api/demo/v2/catalog", 403)
                self.assertEqual(len(self.recette), count)
                self.assertEqual(self.product, [])
                self.assertEqual(self.request("/catalogue", 200), "product.sock")
                self.assertRegex(self.product[-1][2]["x-aw-favorites-scope"], r"^[0-9a-f]{64}$")
                form = Form(self.request("/acces/deconnexion", 200))
                self.request("/acces/deconnexion", 200, method="POST", headers=["Origin: " + ORIGIN],
                             data=urlencode({"csrfmiddlewaretoken": form.fields["csrfmiddlewaretoken"]}))
                self.assertIn("clear-site-data:", self.headers)
                for path in [DOCUMENT, CATALOG, ASSET]:
                    self.request(path, 401)
                self.login(DOCUMENT)
            with self.edge(False):
                self.request(DOCUMENT, 403)
                self.assertEqual(self.request("/catalogue", 200), "product.sock")
        with self.start_auth(False), self.edge(True):
            self.request(DOCUMENT, 403)
            self.assertEqual(self.request("/catalogue", 200), "product.sock")
        self.assertEqual(len(self.recette), count)
        self.assertEqual([request[1] for request in self.product], ["/catalogue"] * 3)


if __name__ == "__main__":
    unittest.main()
