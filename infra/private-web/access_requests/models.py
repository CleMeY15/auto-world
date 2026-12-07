from django.contrib.auth.models import User
from django.db import models


class Application(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="application")
    reason = models.CharField(max_length=400, blank=True)
    state = models.CharField(max_length=10, default="pending")
    created = models.DateTimeField(auto_now_add=True)
    changed = models.DateTimeField(auto_now=True)


class Decision(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="access_history")
    actor = models.CharField(max_length=150)
    action = models.CharField(max_length=10)
    reason = models.CharField(max_length=400, blank=True)
    created = models.DateTimeField(auto_now_add=True)


class Notice(models.Model):
    application = models.ForeignKey(Application, on_delete=models.CASCADE, related_name="notices")
    kind = models.CharField(max_length=10)
    status = models.CharField(max_length=8, default="queued")


class Bucket(models.Model):
    digest = models.CharField(max_length=64, primary_key=True)
    expires = models.DateTimeField(db_index=True)
    count = models.PositiveIntegerField(default=0)
