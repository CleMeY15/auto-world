from datetime import timedelta

from django.contrib.auth.models import User
from django.db import models, transaction
from django.utils import timezone
from django.utils.crypto import salted_hmac


class Application(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="application")
    reason = models.CharField(max_length=400, blank=True)
    state = models.CharField(max_length=10, default="unverified")
    created = models.DateTimeField(auto_now_add=True)
    token_digest = models.CharField(max_length=64, null=True)
    changed = models.DateTimeField(auto_now=True)


class Decision(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="access_history")
    actor = models.CharField(max_length=150)
    action = models.CharField(max_length=10)
    reason = models.CharField(max_length=400, blank=True)
    created = models.DateTimeField(auto_now_add=True)


class Notice(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="access_notices")
    kind = models.CharField(max_length=10)
    status = models.CharField(max_length=8, default="queued")


class Bucket(models.Model):
    digest = models.CharField(max_length=64, primary_key=True)
    expires = models.DateTimeField(db_index=True)
    count = models.PositiveIntegerField(default=0)


def allowed(key, value, limit):
    now = timezone.now()
    digest = salted_hmac("access-quota:" + key, value, algorithm="sha256").hexdigest()
    with transaction.atomic():
        bucket, _ = Bucket.objects.get_or_create(digest=digest, defaults={"expires": now + timedelta(hours=1)})
        if bucket.expires <= now:
            bucket.count = 0
            bucket.expires = now + timedelta(hours=1)
        if bucket.count >= limit:
            return False
        bucket.count += 1
        bucket.save()
        return True


def expired_unverified():
    return User.objects.filter(is_active=False, is_staff=False, application__state="unverified",
                               application__created__lte=timezone.now() - timedelta(days=1))
