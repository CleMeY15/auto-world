"""Installed authority, actual CSRF middleware, separate SQLite connections and old app registry."""
import concurrent.futures
import json
import os
from pathlib import Path
import secrets
import sqlite3
import subprocess
import sys
import tempfile
import threading
import time
import unittest

HERE = Path(__file__).resolve().parents[1]
CORPUS = HERE / "test/member-criteria.json"


class Authority(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name)
        cls.install = cls.root / "installed"
        subprocess.run([HERE / "install-authority", cls.install], check=True)
        (cls.root / "key").write_text(secrets.token_hex(32))
        (cls.install / "old_settings.py").write_text('from settings import *\nINSTALLED_APPS = [app for app in INSTALLED_APPS if app != "member_library"]\n')
        os.environ.update(PRIVATE_WEB_STATE=temp.name, PYTHONPATH=str(cls.install), DJANGO_SETTINGS_MODULE="settings",
                          AUTOFIND_PRIVATE_CATALOG="1", AUTOFIND_MEMBER_LIBRARY="1")
        sys.path.insert(0, str(cls.install))
        cls.django("migrate", "--noinput", old=True)
        cls.django("shell", "-c", "from django.contrib.auth.models import User; User.objects.create_user('a')", old=True)
        cls.django("migrate", "--noinput")
        cls.django("migrate", "--check")
        import django
        django.setup()

    @classmethod
    def django(cls, *args, old=False):
        subprocess.run([sys.executable, "-m", "django", *args], cwd=cls.install, check=True, stdout=subprocess.DEVNULL,
                       env={**os.environ, "DJANGO_SETTINGS_MODULE": "old_settings" if old else "settings"})

    def client(self, username):
        from django.test import Client
        from django.contrib.auth.models import User
        c = Client(enforce_csrf_checks=True, HTTP_HOST="autofind.tech", HTTP_ORIGIN="https://autofind.tech")
        c.force_login(User.objects.get_or_create(username=username)[0])
        c.defaults["HTTP_X_AW_EXPECTED_SCOPE"] = c.get("/session-check", HTTP_X_ORIGINAL_URI="/catalogue")["X-Aw-Favorites-Scope"]
        c.defaults["HTTP_X_CSRFTOKEN"] = self.read(c)["csrf"]
        return c

    def read(self, client):
        response = client.get("/acces/collection", secure=True)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def post(self, client, data, status, **headers):
        response = client.post("/acces/collection/modifier", data, content_type="application/json", secure=True, **headers)
        self.assertEqual(response.status_code, status)
        self.assertIn("no-store", response["Cache-Control"])

    def test_isolation_rollback_and_contract(self):
        a, a2, b = [self.client(name) for name in ("a", "a", "b")]
        add = {"revision": 0, "op": "addFavorite", "id": "lp-ABCD1234"}
        self.post(a, add, 403, HTTP_X_CSRFTOKEN="")
        self.post(b, add, 403, HTTP_X_AW_EXPECTED_SCOPE=a.defaults["HTTP_X_AW_EXPECTED_SCOPE"])
        self.post(a, {**add, "owner": 1}, 400)
        self.post(a, " "*16385, 413)
        self.post(a, {**add, "id": "42"}, 400)
        self.post(a, {**add, "op": "addSearch", "name": "Autre", "criteria": "q=x"}, 400)
        self.post(a, add, 200)
        self.assertEqual(self.read(a2)["favorites"], ["lp-ABCD1234"])
        self.assertEqual(self.read(b)["favorites"], [])
        self.post(a2, {**add, "revision": 1, "op": "removeFavorite"}, 200)
        self.post(a, add, 409)
        self.assertEqual(self.read(a)["revision"], 2)
        subprocess.run([sys.executable, "accounts.py", "remove", "a"], check=True, cwd=self.install,
                       env={**os.environ, "DJANGO_SETTINGS_MODULE": "old_settings"})
        self.assertEqual(self.read(self.client("a"))["revision"], 0)

    def test_racing_last_slot_and_lock(self):
        one, two = self.client("race"), self.client("race")
        for i in range(11):
            self.post(one, {"op": "addFavorite", "revision": i, "id": f"lp-{i+1:08d}"}, 200)
        self.concurrent_add(one, two, 11)
        self.assertEqual(len(self.read(one)["favorites"]), 12)
        with sqlite3.connect(self.root / "auth.sqlite3") as lock:
            lock.execute("BEGIN IMMEDIATE")
            start = time.monotonic()
            self.post(one, {"op": "removeFavorite", "revision": 12, "id": "lp-00000001"}, 503)
            self.assertLess(time.monotonic()-start, 12)
            lock.rollback()

    def test_racing_first_write(self):
        self.concurrent_add(self.client("first"), self.client("first"), 0)

    def concurrent_add(self, one, two, revision):
        from django.db import connections
        barrier = threading.Barrier(2)
        def writer(pair):
            client, key = pair
            try:
                barrier.wait(timeout=5)
                return client.post("/acces/collection/modifier", {"op": "addFavorite", "revision": revision, "id": key},
                                   content_type="application/json", secure=True).status_code
            finally:
                connections.close_all()
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            self.assertEqual(sorted(pool.map(writer, [(one, "lp-00000051"), (two, "lp-00000052")])), [200, 409])

    def test_contract_limits_and_denials(self):
        from django.test import Client
        from unittest.mock import patch
        a = self.client("searches")
        for i in range(8):
            self.post(a, {"op": "addSearch", "revision": i, "criteria": f"source=leparking&q={i}", "name": str(i)}, 200)
        self.post(a, {"op": "addSearch", "revision": 8, "criteria": "source=leparking&q=extra", "name": "Extra"}, 409)
        self.assertEqual([r["name"] for r in self.read(a)["searches"]], list("01234567"))
        self.post(a, {"op": "removeSearch", "revision": 8, "criteria": "source=leparking&q=4"}, 200)
        endpoint = "/acces/collection"
        with patch.dict(os.environ, {"AUTOFIND_MEMBER_LIBRARY": "0"}):
            self.assertEqual(a.get(endpoint).status_code, 404)
        for response, code in [
            (Client(HTTP_HOST="autofind.tech").get(endpoint), 401),
            (a.get(endpoint+"?owner=1"), 400), (a.get(endpoint+"/modifier"), 405),
            (a.post(endpoint+"/modifier", "{}", content_type="text/plain", secure=True), 415),
            (a.post(endpoint+"/modifier", "{}", content_type="application/json", secure=True, HTTP_ORIGIN="https://elsewhere.test"), 403),
        ]:
            self.assertEqual(response.status_code, code)
            self.assertIn("no-store", response["Cache-Control"])

    def test_private_export_and_erasure(self):
        client = self.client("rights")
        self.post(client, {"op": "addFavorite", "id": "lp-00000042", "revision": 0}, 200)
        def rights(action):
            return subprocess.check_output([sys.executable, "-m", "member_library.rights", action, "rights"],
                                           cwd=self.install, text=True)
        self.assertEqual(json.loads(rights("export")), {"favorites": ["lp-00000042"], "searches": []})
        rights("erase")
        self.assertEqual(self.read(client)["revision"], 2)
        self.post(client, {"op": "addFavorite", "id": "lp-00000042", "revision": 0}, 409)
        self.assertEqual(json.loads(rights("export")), {"favorites": [], "searches": []})

    def test_source_only_search_can_only_be_removed(self):
        from member_library.models import Collection
        c = self.client("old-search")
        favorite = "lp-00000042"
        self.post(c, {"op": "addFavorite", "id": favorite, "revision": 0}, 200)
        search = {"criteria": "source=leparking", "name": "Ma recherche"}
        self.post(c, {"op": "addSearch", **search, "revision": 1}, 400)
        Collection.objects.filter(owner__username="old-search").update(document={
            "favorites": [favorite], "searches": [search]})
        self.assertEqual(self.read(c)["searches"], [search])
        self.post(c, {"op": "removeSearch", "criteria": search["criteria"], "revision": 1}, 200)
        current = self.read(c)
        self.assertEqual((current["favorites"], current["searches"]), ([favorite], []))

    def test_unknown_or_corrupt_collection_preserved(self):
        from member_library.models import Collection
        c = self.client("future")
        self.post(c, {"op": "addFavorite", "id": "lp-00000042", "revision": 0}, 200)
        for version, doc in [(3, {"future": "format"}), (1, {"favorites": ["lp-00000042"], "searches": [], "extra": 1})]:
            row = Collection.objects.filter(owner__username="future")
            row.update(format=version, document=doc)
            self.assertEqual(c.get("/acces/collection").status_code, 409)
            self.post(c, {"op": "removeFavorite", "id": "lp-00000042", "revision": 1}, 409)
            self.assertEqual(row.get().document, doc)

    def test_z_reverse_migration(self):
        self.django("migrate", "member_library", "zero")
        with sqlite3.connect(self.root / "auth.sqlite3") as db:
            self.assertFalse(db.execute("SELECT 1 FROM sqlite_master WHERE name LIKE 'member_library_%'").fetchall())
        self.django("migrate")
        self.django("migrate", "--check")

    def test_corpus(self):
        from member_library.contract import criteria_valid, name_valid, listing_id
        data = json.loads(CORPUS.read_text())
        for check, validate in [("criteria", criteria_valid), ("names", name_valid), ("listingIds", listing_id)]:
            for value, expected in data[check]:
                self.assertEqual(validate(value), expected, value)


if __name__ == "__main__":
    unittest.main()
