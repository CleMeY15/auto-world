"""Drain the isolated test queue and inspect the in-memory envelope in the same process."""
import sys
import django
django.setup()
from django.conf import settings
from django.core import mail
from django.core.management import call_command

assert settings.EMAIL_BACKEND == "django.core.mail.backends.locmem.EmailBackend"
if sys.argv[1:] == ["fail"]:
    from unittest.mock import patch
    with patch("access_requests.management.commands.send_access_mail.send_mail", side_effect=TimeoutError):
        call_command("send_access_mail")
elif sys.argv[1] == "link":
    from io import StringIO
    import re
    call_command("send_access_mail", stdout=StringIO())
    message, = [m for m in mail.outbox if m.to == [sys.argv[2]]]
    print(re.search(r"https://autofind.tech(/acces/confirmer\?token=\S+)", message.body).group(1))
elif sys.argv[1] == "expire":
    from datetime import timedelta
    from django.utils.timezone import now
    from access_requests.models import Application
    assert Application.objects.filter(user__username=sys.argv[2], state="unverified").update(
        created=now() - timedelta(hours=25)) == 1
elif sys.argv[1:] == ["age"]:
    from django.contrib.sessions.backends.db import SessionStore
    from django.contrib.sessions.models import Session
    for row in Session.objects.all():
        session = SessionStore(row.session_key)
        session["authenticated_at"] = 0
        session.save()
else:
    call_command("send_access_mail")
    assert any(message.to == [sys.argv[1]] and sys.argv[2] in message.body for message in mail.outbox)
