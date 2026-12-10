"""Run directly with the system Django. All state belongs to this process."""
import os
from pathlib import Path
import tempfile
import re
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

    def confirmation_url(self):
        call_command("send_access_mail")
        match = re.search(r"https://autofind.tech(/acces/confirmer\?token=\S+)", mail.outbox[-1].body)
        self.assertIsNotNone(match, "Le courriel doit contenir le lien de confirmation")
        return match.group(1)

    def confirmed(self, **fields):
        self.apply(**fields)
        link = self.confirmation_url()
        self.assertContains(self.client.post(link, {"password": self.password}), "Adresse e-mail confirmée")
        return link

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
        self.assertEqual(Notice.objects.count(), 3)

    def test_collision_notice_only_goes_to_holder(self):
        User.objects.create_user("Titulaire", email="titulaire@example.test", password=os.urandom(20).hex())
        for fields in ({"email": "Titulaire@example.test"}, {"username": "Titulaire"}, {"username": "titulaire"}):
            self.assertEqual(self.apply(**fields).url, "/acces/demande?recu=1")
            self.assertContains(self.sign_in(fields.get("username", "Lou")), "Identifiant ou mot de passe incorrect")
        self.assertFalse(Application.objects.exists())
        call_command("send_access_mail")
        self.assertIn("votre adresse e-mail", mail.outbox[0].body)
        self.assertIn("votre identifiant", mail.outbox[1].body)
        self.assertTrue(all("/acces/confirmer" not in msg.body for msg in mail.outbox))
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
        self.confirmed()
        self.sign_in()
        self.assertContains(self.action("approve"), "Confirmer")
        self.assertEqual(Application.objects.get().state, "pending")

    def test_validation(self):
        for data in [dict(password="short"), dict(password="1" * 15), dict(username="a b"), dict(username="Аlice"),
                     dict(email="ſ@example.org"), dict(reason="x" * 401), dict(informed=""), dict(email="broken")]:
            self.assertContains(self.apply(**data), "errorlist")
        self.assertFalse(Application.objects.exists())

    def test_auth_state_and_rights(self):
        self.confirmed()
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
        self.confirmed()
        strict = Client(enforce_csrf_checks=True)
        self.assertEqual(strict.post("/acces/demande", self.form).status_code, 403)
        strict.force_login(self.staff)
        self.assertEqual(strict.post("/admin/acces", {"action": "approve"}).status_code, 403)
        self.client.force_login(self.staff)
        self.assertContains(self.action("approve"), "Reconnectez-vous", status_code=403)
        self.assertEqual(Application.objects.get().state, "pending")

    def test_two_sessions_and_account_erasure(self):
        self.confirmed()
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
        self.confirmed()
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
        self.confirmed()
        call_command("send_access_mail")
        self.assertEqual(mail.outbox[1].to, ["admin@example.test"])
        self.sign_in()
        self.action("approve", confirm="yes")
        with patch("access_requests.management.commands.send_access_mail.send_mail", side_effect=TimeoutError):
            call_command("send_access_mail")
        self.assertContains(self.client.get("/admin/acces?etat=tous"), "E-mail non envoyé")
        self.assertTrue(User.objects.get(username="Lou").is_active)
        self.action("resend")
        call_command("send_access_mail")
        call_command("send_access_mail")
        self.assertEqual(len(mail.outbox), 3)
        self.assertIn("/acces/connexion", mail.outbox[-1].body)
        self.assertEqual(mail.outbox[-1].to, ["lou@example.test"])

    @override_settings(ACCESS_NOTIFY_ADMIN=False)
    def test_mail_optional_and_refusal(self):
        self.confirmed()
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
        for i in range(2):
            self.confirmed(username=f"lou{i}", email=f"lou{i}@example.test")
        self.apply(username="extra", email="extra@example.test")
        self.assertEqual(Application.objects.count(), 2)
        self.assertEqual(Notice.objects.filter(kind="pending").count(), 1)
        self.assertEqual(Notice.objects.filter(kind="capacity").count(), 1)
        Application.objects.first().user.delete()
        self.confirmed(username="again", email="again@example.test")
        call_command("send_access_mail")
        self.assertEqual(sum(m.to == ["admin@example.test"] and "plafond" in m.body for m in mail.outbox), 1)

    @override_settings(ACCESS_PENDING_LIMIT=2)
    def test_full_queue_preserves_confirmation_until_space_available(self):
        self.confirmed(username="first", email="first@example.test")
        self.apply(username="second", email="second@example.test")
        second = self.confirmation_url()
        self.apply(username="third", email="third@example.test")
        third = self.confirmation_url()
        payload = {"password": self.password}
        self.assertContains(self.client.post(second, payload), "Adresse e-mail confirmée")
        self.assertEqual(self.client.post(third, payload).status_code, 503)
        self.assertEqual(Application.objects.filter(state="pending").count(), 2)
        User.objects.get(username="first").delete()
        self.assertContains(self.client.post(third, payload), "Adresse e-mail confirmée")
        self.assertEqual(Notice.objects.filter(kind="capacity").count(), 1)

    def test_confirmation_requires_both_mailbox_and_password(self):
        self.apply()
        self.sign_in()
        self.assertEqual(self.action("approve", confirm="yes").status_code, 409)
        self.assertFalse(Notice.objects.filter(kind="pending").exists())
        link = self.confirmation_url()
        self.assertContains(self.client.get(link), "Confirmer votre adresse")
        self.assertContains(self.client.post(link, {"password": "erreur"}), "Mot de passe incorrect")
        self.assertEqual(Application.objects.get().state, "unverified")
        self.assertContains(self.client.post(link, {"password": self.password}), "Adresse e-mail confirmée")
        self.assertEqual(Notice.objects.filter(kind="pending").count(), 1)

    def test_consumed_link(self):
        link = self.confirmed()
        self.assertEqual(self.client.post(link, {"password": self.password}).status_code, 410)
        self.assertEqual(Notice.objects.filter(kind="pending").count(), 1)

    def test_expired_signature_and_tampering(self):
        from time import time
        self.apply()
        link = self.confirmation_url()
        self.assertEqual(self.client.get(link + "x").status_code, 410)
        with patch("django.core.signing.time.time", return_value=time() + 86401):
            self.assertEqual(self.client.get(link).status_code, 410)
        self.assertEqual(Application.objects.get().state, "unverified")

    def test_expiry_release_and_purge(self):
        self.apply()
        first_id = Application.objects.get().user_id
        link = self.confirmation_url()
        Application.objects.update(created=now() - timedelta(hours=24))
        self.assertEqual(self.client.post(link, {"password": self.password}).status_code, 410)
        self.apply()
        self.assertNotEqual(Application.objects.get().user_id, first_id)
        self.assertEqual(self.client.get(link).status_code, 410)
        Application.objects.update(created=now() - timedelta(hours=24))
        call_command("purge_access")
        self.assertFalse(Application.objects.exists())

    def test_legacy_lossy_idna_never_redirects_mail(self):
        holder = User.objects.create_user("Lou", email="lou@faß.example")
        self.apply(username="Other", email="lou@xn--fa-hia.example")
        self.assertFalse(Application.objects.exists())
        self.sign_in()
        listing = self.client.get("/admin/acces?etat=tous")
        self.assertNotContains(listing, "fass.example")
        self.assertContains(listing, r"fa\xdf.example")
        call_command("send_access_mail")
        self.assertEqual(Notice.objects.get(user=holder, kind="dup_email").status, "failed")
        self.assertFalse(mail.outbox)

    def test_strip_controls_before_username_validation(self):
        self.apply(username="L\u2069o\u202du", reason="Mon\u202a motif\u202e\x01")
        self.assertEqual(User.objects.get(username="Lou").application.reason, "Mon motif")

    def test_idna_legacy_display(self):
        holder = User.objects.create_user("Lou", email="jean@gооgle.com", is_active=False)
        Application.objects.create(user=holder, reason="Domaine international", state="pending")
        self.sign_in()
        for response in (self.client.get("/admin/acces"), self.action("approve")):
            self.assertContains(response, "jean@" + "gооgle.com".encode("idna").decode())
            self.assertContains(response, "Domaine internationalisé")
            self.assertContains(response, "Domaine international")
            self.assertNotContains(response, "gооgle.com")

    def test_idna_and_controls(self):
        self.confirmed(username="L\u202eou", email="jean@gооgle.com", reason="Mon\u2066 motif\x07")
        self.sign_in()
        for response in (self.client.get("/admin/acces"), self.action("approve")):
            self.assertContains(response, "jean@" + "gооgle.com".encode("idna").decode())
            self.assertContains(response, "Domaine internationalisé")
            self.assertContains(response, "Mon motif")
            self.assertNotContains(response, "gооgle.com")

    def test_subnet_quota(self):
        def trap(ip):
            return self.client.post("/acces/demande", {"website": "trap"}, HTTP_X_REAL_IP=ip).status_code
        for i in range(12):
            self.assertEqual(trap(f"2001:db8:0:1::{i+1}"), 302)
            self.assertEqual(trap("192.0.2.1"), 302)
        self.assertEqual(trap("2001:db8:0:1:abcd::2"), 429)
        self.assertEqual(trap("2001:db8:0:2::1"), 302)
        self.assertEqual(trap("192.0.2.1"), 429)
        self.assertEqual(trap("192.0.2.2"), 302)

    @override_settings(ACCESS_MAIL_HOURLY_LIMIT=1)
    def test_delivery_cap_and_deferral(self):
        self.apply()
        self.apply(username="Dubois", email="dubois@example.test")
        link = self.confirmation_url()
        self.client.post(link, {"password": self.password})
        call_command("send_access_mail")
        self.assertEqual([m.to for m in mail.outbox], [["lou@example.test"], ["admin@example.test"]])
        Bucket.objects.update(expires=now())
        call_command("send_access_mail")
        self.assertEqual(mail.outbox[-1].to, ["dubois@example.test"])

    def test_access_page_csp(self):
        self.assertContains(self.client.get("/acces/demande"), "Content-Security-Policy")

    def test_neutral_login_hint(self):
        self.assertContains(self.client.get("/acces/connexion"), "Si votre demande est en attente d’approbation")

    @override_settings(ACCESS_RELAY="Relais de recette", ACCESS_TRANSFERS="Transfert de recette")
    def test_disclosures(self):
        response = self.client.get("/acces/demande")
        for value in ("Relais de recette", "Transfert de recette", "adresse IP", "24 heures", "Adresse e-mail"):
            self.assertContains(response, value)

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
        self.confirmed()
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
        self.assertEqual(Notice.objects.count(), 2)
        with override_settings(ACCESS_ADMIN_EMAIL="admin@example.test"):
            call_command("send_access_mail")
        link = re.search(r"https://autofind.tech(/acces/confirmer\?token=\S+)", mail.outbox[0].body).group(1)
        self.assertEqual(race([Client(), Client()], link, [{"password": password}] * 2), [200, 410])
        User.objects.create_user("Pilote", password=password, is_staff=True)
        admins = [Client(), Client()]
        for admin in admins:
            admin.post("/acces/connexion", {"username": "Pilote", "password": password})
        target = Application.objects.get().user_id
        changes = [dict(account=target, action=action, confirm="yes") for action in ["approve", "refuse"]]
        self.assertEqual(race(admins, "/admin/acces", changes), [302, 409])
        self.assertEqual(Decision.objects.count(), 1)
        self.assertEqual(Notice.objects.count(), 3)
        app = Application.objects.get()
        self.assertEqual(app.user.is_active, app.state == "approved")


if __name__ == "__main__":
    settings.DATABASES["default"].setdefault("TEST", {})["NAME"] = Path(root.name, "tests.sqlite3")
    call_command("test", "__main__", verbosity=1)
