from datetime import timedelta

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils.timezone import now

from access_requests.models import Bucket


class Command(BaseCommand):
    help = "Efface les refus de plus de 30 jours et les compteurs anti-abus expirés."

    @transaction.atomic
    def handle(self, *args, **options):
        User.objects.filter(application__state="refused", is_staff=False, is_active=False,
                            application__changed__lte=now() - timedelta(days=30)).delete()
        Bucket.objects.filter(expires__lte=now()).delete()
