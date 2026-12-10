from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils.timezone import now

from access_requests.models import Bucket, expired_unverified


class Command(BaseCommand):
    help = "Efface les demandes inactives hors durée de conservation et les compteurs anti-abus expirés."

    @transaction.atomic
    def handle(self, *args, **options):
        expired_unverified().delete()
        User.objects.filter(application__state__in=("pending", "refused", "revoked"), is_staff=False, is_active=False,
                            application__changed__lte=now() - timedelta(days=settings.ACCESS_RETENTION_DAYS)).delete()
        Bucket.objects.filter(expires__lte=now()).delete()
