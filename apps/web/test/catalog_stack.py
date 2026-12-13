"""Exercise the staged boundary on loopback only, without root or service installation."""
import contextlib
import os
import json
from http.server import BaseHTTPRequestHandler
from socketserver import UnixStreamServer
from threading import Thread
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time

REPO = Path(__file__).resolve().parents[3]
HERE = REPO / "infra/private-web"


def port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def stop(child):
    if child.poll() is None:
        child.terminate()
        child.wait(timeout=10)


def wait_for(path, child):
    for _ in range(100):
        if child.poll() is not None:
            raise RuntimeError("Service exited during startup")
        if path.exists():
            return
        time.sleep(.1)
    raise RuntimeError("Service did not start")


class EmptyCatalogue(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path.partition("?")[0] != "/internal/leparking":
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps({
            "dataset": "autoworld/leparking", "items": [], "brands": [], "modelsByBrand": {},
            "filterOptions": {key: [] for key in ("fuel", "gearbox", "body", "color", "upholstery")},
            "next_cursor": None,
        }).encode())

    def log_message(self, *args):
        pass


with tempfile.TemporaryDirectory(prefix="aw-private-") as directory, contextlib.ExitStack() as cleanup:
    tmp = Path(directory)
    tls_port, http_port = port(), port()
    host = f"localhost:{tls_port}"
    url = f"https://{host}"
    (tmp / "key").write_text(secrets.token_urlsafe(64))
    (tmp / "test_settings.py").write_text("from settings import *\nALLOWED_HOSTS = ['localhost']\n")
    env = {**os.environ, "PRIVATE_WEB_STATE": directory, "DJANGO_SETTINGS_MODULE": "test_settings",
           "PYTHONDONTWRITEBYTECODE": "1", "PYTHONPATH": os.pathsep.join(
               [directory, str(HERE), os.environ.get("PYTHONPATH", "")]),
           "TEST_PASSWORD": secrets.token_urlsafe(32), "TEST_URL": url,
           "PRIVATE_WEB_SOCKET": str(tmp / "web.sock"), "NODE_ENV": "production",
           "AUTOFIND_PRIVATE_CATALOG": "1", "AUTOFIND_PRIVATE_RECETTE": "0",
           "AUTO_WORLD_DEMO": "0", "AUTO_WORLD_WEB_BACKEND": "disabled",
           "NEXT_PUBLIC_PRIVATE_WEB": "1", "NEXT_TELEMETRY_DISABLED": "1"}

    def run(args, **kwargs):
        return subprocess.run(args, env=env, cwd=HERE, check=True, **kwargs)

    def start(args, cwd):
        child = subprocess.Popen(args, env=env, cwd=cwd)
        cleanup.callback(stop, child)
        return child

    run([sys.executable, "-m", "django", "migrate", "--noinput", "--verbosity", "0"])
    run([sys.executable, "-m", "django", "shell", "-c",
         "import os; from django.contrib.auth import get_user_model; "
         "get_user_model().objects.create_user('invite', password=os.environ['TEST_PASSWORD'])"])
    run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
         "-subj", "/CN=localhost", "-keyout", str(tmp / "privkey"), "-out", str(tmp / "cert")],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    env.update(RUNTIME_DIRECTORY=directory, CREDENTIALS_DIRECTORY=directory)
    run([str(HERE / "render-edge"), "loopback"])
    config = (tmp / "nginx.conf").read_text()
    for public, isolated in {
        "listen 127.0.0.1:18080 ": f"listen 127.0.0.1:{http_port} ",
        "listen 127.0.0.1:18443 ": f"listen 127.0.0.1:{tls_port} ",
        "listen [::1]:18080 ": f"listen [::1]:{http_port} ",
        "listen [::1]:18443 ": f"listen [::1]:{tls_port} ",
        "/run/aw-private-auth/auth.sock": str(tmp / "auth.sock"),
        "/run/aw-private-product/web.sock": env["PRIVATE_WEB_SOCKET"],
        "/etc/aw-private-web/fullchain.pem": str(tmp / "cert"),
        str(tmp / "tls-key"): str(tmp / "privkey"),
        "https://autofind.tech": url, "Host autofind.tech": f"Host {host}",
        "autofind.tech": "localhost",
    }.items():
        config = config.replace(public, isolated)
    assert "listen [::]" not in config and "listen 443" not in config and "listen 80" not in config
    (tmp / "nginx.conf").write_text(config)
    auth = start([sys.executable, "-m", "gunicorn", "--bind", f"unix:{tmp}/auth.sock",
                  "--no-control-socket", "wsgi_private:application"], HERE)
    reader_dir = tmp / "reader"
    reader_dir.mkdir()
    reader = UnixStreamServer(str(reader_dir / "reader.sock"), EmptyCatalogue)
    cleanup.callback(reader.server_close)
    Thread(target=reader.serve_forever, daemon=True).start()
    cleanup.callback(reader.shutdown)
    product = start(["bwrap", "--die-with-parent", "--ro-bind", "/", "/", "--dev", "/dev",
                     "--proc", "/proc", "--bind", directory, directory,
                     "--ro-bind", str(reader_dir), "/run/aw-private-catalog", "node", str(HERE / "product.cjs")], REPO / "apps/web")
    wait_for(tmp / "auth.sock", auth)
    wait_for(tmp / "web.sock", product)
    nginx = os.environ.get("PRIVATE_WEB_NGINX") or shutil.which("nginx")
    run([nginx, "-t", "-p", directory, "-c", str(tmp / "nginx.conf")])
    # Validate the shipped syslog directive before isolating test traffic from the host journal.
    syslog_target = "syslog:server=unix:/dev/log,tag=aw_private_edge"
    assert syslog_target in config
    (tmp / "nginx.conf").write_text(config.replace(syslog_target, str(tmp / "access.log")))
    (tmp / "nginx.pid").unlink(missing_ok=True)  # nginx -t may create an empty pidfile.
    edge = start([nginx, "-p", directory, "-c", str(tmp / "nginx.conf")], HERE)
    wait_for(tmp / "nginx.pid", edge)
    run(["node", str(REPO / "apps/web/test/member-analyser.mjs")])
