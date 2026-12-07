"""Drain the isolated test queue and inspect the in-memory envelope in the same process."""
import sys
import django
django.setup()
from django.conf import settings
from django.core import mail
from django.core.management import call_command

assert settings.EMAIL_BACKEND == "django.core.mail.backends.locmem.EmailBackend"
call_command("send_access_mail")
message, = mail.outbox
assert message.to == [sys.argv[1]]
assert sys.argv[2] in message.body
