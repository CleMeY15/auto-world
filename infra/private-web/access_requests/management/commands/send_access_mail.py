from datetime import timedelta
from hashlib import sha256
import secrets
import fcntl
import smtplib

from django.core import signing
from django.db import transaction
from django.utils import timezone
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.core.management.base import BaseCommand, CommandError

from access_requests.forms import delivery_address
from access_requests.models import Application, Notice, allowed


class Command(BaseCommand):
    help = "Expédie un lot de notifications en attente."

    def handle(self, *args, **options):
        if not getattr(settings, "ACCESS_ADMIN_EMAIL", None):
            raise CommandError("Credential de messagerie manquant.")
        messages = {
            "received": ("Demande reçue", "Votre demande d’accès a été reçue et sera examinée."),
            "duplicate": ("Demande d’accès", "Une demande d’accès correspond à votre compte."),
            "dup_email": ("Demande d’accès", "Une demande d’accès a été faite avec votre adresse e-mail."),
            "dup_name": ("Demande d’accès", "Une demande d’accès a été faite avec votre identifiant."),
            "dup_both": ("Demande d’accès", "Une demande d’accès a été faite avec votre identifiant et votre adresse e-mail."),
            "capacity": ("File de demandes complète", "Le plafond de demandes confirmées en attente est atteint."),
            "pending": ("Nouvelle demande d’accès", "Une demande est à examiner sur https://autofind.tech/admin/acces."),
            "approved": ("Accès approuvé", "Votre accès est approuvé. Connectez-vous sur https://autofind.tech/acces/connexion."),
            "refused": ("Demande d’accès refusée", "Votre demande d’accès à AutoFindex a été refusée."),
        }
        with (settings.STATE / "mail.lock").open("a") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                return
            # An interrupted delivery has unknown outcome. Require explicit resend.
            Notice.objects.filter(status="sending").update(status="failed")
            queued = Notice.objects.filter(status="queued")
            delivered = failed = 0
            collision_kinds = ("duplicate", "dup_name", "dup_email", "dup_both")
            limited_kinds = ("verify", *collision_kinds)
            for _ in range(50):
                with transaction.atomic():
                    notice = queued.select_related("user").order_by("pk").first()
                    if not notice:
                        break
                    if notice.kind in limited_kinds and not allowed("outgoing", "global", settings.ACCESS_MAIL_HOURLY_LIMIT):
                        # Leave these queued until the next window. Staff and decisions can still proceed.
                        queued = queued.exclude(kind__in=limited_kinds)
                        continue
                    if notice.kind == "verify":
                        nonce = secrets.token_urlsafe(32)
                        current = Application.objects.filter(user=notice.user, state="unverified",
                            created__gt=timezone.now() - timedelta(days=1))
                        if not current.update(token_digest=sha256(nonce.encode()).hexdigest()):
                            notice.delete()
                            continue
                        token = signing.dumps([notice.user_id, nonce], salt="access-verify")
                        subject = "Confirmez votre adresse e-mail"
                        body = ("Pour soumettre votre demande, confirmez votre adresse dans les 24 heures suivant "
                                "la demande avec ce lien : https://autofind.tech/acces/confirmer?token=" + token)
                    else:
                        subject, body = messages[notice.kind]
                    pk = notice.pk
                    notice.status = "sending"
                    notice.save(update_fields=["status"])
                admin = notice.kind in ("pending", "capacity")
                if not admin:
                    body += " Si vous n’êtes pas à l’origine de cette demande, ignorez ce message."
                try:
                    recipient = settings.ACCESS_ADMIN_EMAIL if admin else delivery_address(notice.user.email)
                    sent = send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [recipient])
                except (OSError, smtplib.SMTPException, ValidationError):
                    sent = 0
                Notice.objects.filter(pk=pk).update(status="sent" if sent else "failed")
                if sent and notice.kind in collision_kinds:
                    notice.delete()
                if sent:
                    delivered += 1
                else:
                    failed += 1
            if delivered or failed:
                self.stdout.write(f"Notifications acceptées={delivered} échouées={failed}")
