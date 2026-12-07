"""Run directly with the system Django. All state belongs to this process."""
import os
from pathlib import Path
import tempfile
from datetime import timedelta
import sys
from unittest.mock import patch

root = tempfile.TemporaryDirectory()
os.environ.update(PRIVATE_WEB_STATE=root.name, AW_ACCESS_OPEN="1", AW_ACCESS_CONTROLLER="AutoFindex (recette)",
                  AW_ACCESS_LEGAL_BASIS="Intérêt légitime à gérer les accès de recette", AW_ACCESS_CONTACT="privacy@example.test",
                  DJANGO_SETTINGS_MODULE="settings")
Path(root.name, "key").write_text(os.urandom(40).hex())
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import django
django.setup()
from django.contrib.auth.models import User
from django.core import mail
from django.core.management import call_command
from django.db import connection, connections
from django.conf import settings
from django.test import Client, TestCase, TransactionTestCase, override_settings
from django.utils.timezone import now
from access_requests.models import Application, Bucket, Decision, Notice


@override_settings(ALLOWED_HOSTS=["testserver"], ACCESS_ADMIN_EMAIL="admin@example.test",
                   PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class AccessTests(TestCase):
    def setUp(self):
        self.password = os.urandom(20).hex()
        self.form = dict(username="Lou", email="Lou@EXAMPLE.TEST", password=self.password, informed="on",
                         reason="<b>Motif</b>")
        self.staff = User.objects.create_user("Pilote", password=self.password, is_staff=True)

    def apply(self, **fields):
        return self.client.post("/acces/demande", self.form | fields, HTTP_X_REAL_IP="192.0.2.1")

    def sign_in(self, name="Pilote", password=None):
        return self.client.post("/acces/connexion", dict(username=name, password=password or self.password))

    def action(self, action, **data):
        return self.client.post("/admin/acces", dict(account=User.objects.get(username="Lou").pk, action=action) | data)

    def test_duplicates_trap_and_normalization(self):
        receipt = self.apply().url
        self.assertEqual(self.apply(email="another@example.test").url, receipt)
        self.assertEqual(self.apply(username="Other").url, receipt)
        self.assertEqual(self.apply(username="Bot", website="filled").url, receipt)
        self.assertEqual(Application.objects.count(), 1)
        self.assertEqual(User.objects.get(username="Lou").email, "lou@example.test")
        self.assertEqual(Notice.objects.count(), 4)

    def test_collision_notice_only_goes_to_holder(self):
        User.objects.create_user("Titulaire", email="titulaire@example.test", password=os.urandom(20).hex())
        for fields in ({"email": "Titulaire@example.test"}, {"username": "Titulaire"}, {"username": "titulaire"}):
            self.assertEqual(self.apply(**fields).url, "/acces/demande?recu=1")
            self.assertContains(self.sign_in(fields.get("username", "Lou")), "Identifiant ou mot de passe incorrect")
        self.assertFalse(Application.objects.exists())
        call_command("send_access_mail")
        self.assertEqual([msg.to for msg in mail.outbox], [["titulaire@example.test"]] * 3)

    def test_login_work_is_identical_for_absent_inactive_and_active_accounts(self):
        from django.contrib.auth.hashers import get_hasher
        from django.test.utils import CaptureQueriesContext

        self.apply()
        hasher = get_hasher()
        for username, password in (("Inconnu", self.password), ("Lou", self.password),
                                   ("Pilote", "incorrect")):
            with patch.object(hasher, "encode", wraps=hasher.encode) as encode, CaptureQueriesContext(connection) as queries:
                response = self.sign_in(username, password)
            self.assertContains(response, "Identifiant ou mot de passe incorrect.")
            self.assertEqual(encode.call_count, 1)
            self.assertEqual(sum("auth_user" in query["sql"] for query in queries), 1)
            self.assertFalse(any("access_requests_application" in query["sql"] for query in queries))

    def test_missing_peer(self):
        self.assertEqual(self.client.post("/acces/demande", self.form).status_code, 403)
        self.assertFalse(Bucket.objects.exists())

    def test_approval_confirmation(self):
        self.apply()
        self.sign_in()
        self.assertContains(self.action("approve"), "Confirmer")
        self.assertEqual(Application.objects.get().state, "pending")

    def test_validation(self):
        for data in [dict(password="short"), dict(password="1" * 15), dict(username="a b"), dict(username="Аlice"),
                     dict(reason="x" * 401), dict(informed=""), dict(email="broken")]:
            self.assertContains(self.apply(**data), "errorlist")
        self.assertFalse(Application.objects.exists())

    def test_auth_state_and_rights(self):
        self.apply()
        self.assertContains(self.sign_in("Lou", "wrong"), "Identifiant ou mot de passe incorrect")
        self.assertContains(self.sign_in("Lou"), "Identifiant ou mot de passe incorrect")
        self.assertEqual(self.action("approve").status_code, 403)
        self.sign_in()
        self.assertContains(self.client.get("/admin/acces"), "&lt;b&gt;Motif&lt;/b&gt;")
        self.assertEqual(self.action("refuse").status_code, 200)
        self.assertEqual(Application.objects.get().state, "pending")
        self.action("refuse", confirm="yes", reason="Interne")
        self.assertEqual(Decision.objects.get().actor, "Pilote")
        self.assertEqual(self.action("approve").status_code, 409)
        self.client.logout()
        self.assertContains(self.sign_in("Lou"), "Identifiant ou mot de passe incorrect")
        self.assertContains(self.sign_in("Lou", "wrong"), "Identifiant ou mot de passe incorrect")

    def test_csrf_and_recent_login(self):
        self.apply()
        strict = Client(enforce_csrf_checks=True)
        self.assertEqual(strict.post("/acces/demande", self.form).status_code, 403)
        strict.force_login(self.staff)
        self.assertEqual(strict.post("/admin/acces", {"action": "approve"}).status_code, 403)
        self.client.force_login(self.staff)
        self.assertContains(self.action("approve"), "Reconnectez-vous", status_code=403)
        self.assertEqual(Application.objects.get().state, "pending")

    def test_two_sessions_and_account_erasure(self):
        self.apply()
        self.sign_in()
        self.action("approve", confirm="yes")
        members = [Client(), Client()]
        for browser in members:
            self.assertTrue(browser.login(username="Lou", password=self.password))
            self.assertEqual(browser.get("/session-check", HTTP_X_ORIGINAL_URI="/demo").status_code, 204)
            self.assertEqual(browser.get("/admin/acces").status_code, 403)
        from django.contrib.sessions.models import Session
        member_keys = [browser.session.session_key for browser in members]
        self.action("revoke", confirm="yes")
        self.assertFalse(Session.objects.filter(pk__in=member_keys).exists())
        for browser in members:
            self.assertEqual(browser.get("/session-check", HTTP_X_ORIGINAL_URI="/demo").status_code, 401)
        self.action("delete", confirm="yes")
        self.assertFalse(Application.objects.exists())
        self.assertFalse(Decision.objects.exists())
        self.assertFalse(Notice.objects.exists())

    def test_privacy_and_retention(self):
        self.apply()
        self.sign_in()
        self.action("refuse", confirm="yes")
        call_command("purge_access")
        self.assertTrue(Application.objects.exists())
        Application.objects.update(changed=now() - timedelta(days=30))
        Bucket.objects.update(expires=now())
        call_command("purge_access")
        self.assertFalse(User.objects.filter(username="Lou").exists())
        self.assertFalse(Bucket.objects.exists())
        self.assertTrue(User.objects.filter(pk=self.staff.pk).exists())

    def test_mail_failure_and_resend(self):
        self.apply()
        call_command("send_access_mail")
        self.assertEqual(mail.outbox[1].to, ["admin@example.test"])
        self.sign_in()
        self.action("approve", confirm="yes")
        with patch("access_requests.management.commands.send_access_mail.send_mail", side_effect=TimeoutError):
            call_command("send_access_mail")
        self.assertContains(self.client.get("/admin/acces?etat=tous"), "E‑mail non envoyé")
        self.assertTrue(User.objects.get(username="Lou").is_active)
        self.action("resend")
        call_command("send_access_mail")
        call_command("send_access_mail")
        self.assertEqual(len(mail.outbox), 3)
        self.assertIn("/acces/connexion", mail.outbox[-1].body)
        self.assertEqual(mail.outbox[-1].to, ["lou@example.test"])

    @override_settings(ACCESS_NOTIFY_ADMIN=False)
    def test_mail_optional_and_refusal(self):
        self.apply()
        self.assertFalse(Notice.objects.filter(kind="pending").exists())
        self.sign_in()
        self.action("refuse", confirm="yes", reason="interne")
        call_command("send_access_mail")
        self.assertIn("refusée", mail.outbox[-1].body)
        self.assertNotIn("interne", mail.outbox[-1].body)

    def test_quotas(self):
        for _ in range(3):
            self.apply()
        User.objects.get(username="Lou").delete()
        self.assertEqual(self.apply().status_code, 302)
        self.assertFalse(Application.objects.exists())
        for _ in range(8):
            self.apply(website="trap")
        self.assertEqual(self.apply().status_code, 429)

    @override_settings(ACCESS_PENDING_LIMIT=2, ACCESS_ADMIN_HOURLY_LIMIT=1)
    def test_global_limits(self):
        for i in range(3):
            self.assertEqual(self.apply(username=f"lou{i}", email=f"lou{i}@example.test").status_code, 302)
        self.assertEqual(Application.objects.count(), 2)
        self.assertEqual(Notice.objects.filter(kind="pending").count(), 1)

    @override_settings(ACCESS_RETENTION_DAYS=7)
    def test_expired_pending_and_revoked(self):
        for state in ("pending", "revoked"):
            self.apply()
            Application.objects.update(state=state, changed=now() - timedelta(days=8))
            call_command("purge_access")
            self.assertFalse(Application.objects.exists())
            self.assertFalse(User.objects.filter(username="Lou").exists())

    def test_sqlite_protections(self):
        with connection.cursor() as cursor:
            cursor.execute("SELECT sql FROM sqlite_master WHERE name='aw_access_email'")
            self.assertIn("UNIQUE INDEX aw_access_email ON auth_user(lower(email))", cursor.fetchone()[0])
            cursor.execute("SELECT sql FROM sqlite_master WHERE name='aw_access_legacy_remove'")
            self.assertIn("BEFORE DELETE ON auth_user", cursor.fetchone()[0])

    def test_terminal_rollback_delete(self):
        self.apply()
        self.sign_in()
        self.action("approve", confirm="yes")
        with connection.cursor() as cursor:
            cursor.execute("DELETE FROM auth_user WHERE username=%s", ["Lou"])
        self.assertFalse(Notice.objects.exists())
        self.assertFalse(Decision.objects.exists())

    @override_settings(ACCESS_OPEN=False)
    def test_disabled(self):
        self.assertEqual(self.apply().status_code, 404)
        self.assertEqual(self.client.get("/admin/acces").status_code, 404)
        self.assertNotContains(self.client.get("/acces/connexion"), "Demander un accès")



@override_settings(ALLOWED_HOSTS=["testserver"],
                   PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class AccessRaces(TransactionTestCase):
    def test_simultaneous_requests_and_decisions(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier

        password = os.urandom(24).hex()
        def race(clients, url, payloads):
            ready = Barrier(len(clients))
            def submit(item):
                browser, payload = item
                try:
                    ready.wait(timeout=10)
                    return browser.post(url, payload, HTTP_X_REAL_IP="192.0.2.1").status_code
                finally:
                    connections.close_all()
            with ThreadPoolExecutor(max_workers=len(clients)) as executor:
                return sorted(executor.map(submit, zip(clients, payloads)))

        form = dict(username="Lou", email="lou@example.test", password=password, informed="on")
        self.assertEqual(race([Client(), Client()], "/acces/demande", [form, form]), [302, 302])
        self.assertEqual(Application.objects.count(), 1)
        self.assertEqual(Notice.objects.count(), 3)
        User.objects.create_user("Pilote", password=password, is_staff=True)
        admins = [Client(), Client()]
        for admin in admins:
            admin.post("/acces/connexion", {"username": "Pilote", "password": password})
        target = Application.objects.get().user_id
        changes = [dict(account=target, action=action, confirm="yes") for action in ["approve", "refuse"]]
        self.assertEqual(race(admins, "/admin/acces", changes), [302, 409])
        self.assertEqual(Decision.objects.count(), 1)
        self.assertEqual(Notice.objects.count(), 4)
        app = Application.objects.get()
        self.assertEqual(app.user.is_active, app.state == "approved")


if __name__ == "__main__":
    settings.DATABASES["default"].setdefault("TEST", {})["NAME"] = Path(root.name, "tests.sqlite3")
    call_command("test", "__main__", verbosity=1)
