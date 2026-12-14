from django.conf import settings
from django.db import models


class Collection(models.Model):
    owner = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, primary_key=True)
    format = models.PositiveSmallIntegerField(default=1)
    revision = models.PositiveBigIntegerField()
    document = models.JSONField()
