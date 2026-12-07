import fcntl
import smtplib

from django.conf import settings
from django.core.mail import send_mail
from django.core.management.base import BaseCommand, CommandError

from access_requests.models import Notice


class Command(BaseCommand):
    help = "Expédie un lot de notifications en attente."

    def handle(self, *args, **options):
        if not getattr(settings, "ACCESS_ADMIN_EMAIL", None):
            raise CommandError("Credential de messagerie manquant.")
        messages = {
            "received": ("Demande reçue", "Votre demande d’accès a été reçue et sera examinée."),
            "duplicate": ("Demande d’accès", "Une demande d’accès a été faite avec votre adresse."),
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
            ids = list(Notice.objects.filter(status="queued").order_by("pk").values_list("pk", flat=True)[:50])
            delivered = failed = 0
            for pk in ids:
                if not Notice.objects.filter(pk=pk, status="queued").update(status="sending"):
                    continue
                notice = Notice.objects.select_related("user").filter(pk=pk).first()
                if not notice:
                    continue
                recipient = settings.ACCESS_ADMIN_EMAIL if notice.kind == "pending" else notice.user.email
                subject, body = messages[notice.kind]
                if notice.kind != "pending":
                    body += " Si vous n’êtes pas à l’origine de cette demande, ignorez ce message."
                try:
                    sent = send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [recipient])
                except (OSError, smtplib.SMTPException):
                    sent = 0
                Notice.objects.filter(pk=pk).update(status="sent" if sent else "failed")
                if sent and notice.kind == "duplicate":
                    notice.delete()
                if sent:
                    delivered += 1
                else:
                    failed += 1
            if delivered or failed:
                self.stdout.write(f"Notifications acceptées={delivered} échouées={failed}")
