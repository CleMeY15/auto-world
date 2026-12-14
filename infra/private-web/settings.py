from pathlib import Path
import os

BASE = Path(__file__).resolve().parent
STATE = Path(os.environ.get("PRIVATE_WEB_STATE", "/var/lib/aw-private-auth"))
SECRET_KEY = (STATE / "key").read_text().strip()
DEBUG = False
ALLOWED_HOSTS = ["autofind.tech"]
ROOT_URLCONF = "gateway"
INSTALLED_APPS = ["django.contrib.auth", "django.contrib.contenttypes", "django.contrib.sessions", "member_library"]
DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": STATE / "auth.sqlite3"}}
MIDDLEWARE = [
    "member_library.middleware.api_response",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
]
TEMPLATES = [{"BACKEND": "django.template.backends.django.DjangoTemplates",
              "DIRS": [BASE / "templates"], "APP_DIRS": False}]
LANGUAGE_CODE = "fr"
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_NAME = "__Host-aw-session"
CSRF_COOKIE_NAME = "__Host-aw-csrf"
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = CSRF_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = CSRF_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_AGE = 4 * 60 * 60
SESSION_COOKIE_EXPIRE_AT_BROWSER_CLOSE = True
LOGIN_REDIRECT_URL = "/demo"
DATA_UPLOAD_MAX_MEMORY_SIZE = 16384
DATA_UPLOAD_MAX_NUMBER_FIELDS = 8
CSRF_FAILURE_VIEW = "gateway.csrf_error"
# Request paths and form fields do not belong in operational logs.
LOGGING = {"version": 1, "disable_existing_loggers": False,
           "handlers": {"discard": {"class": "logging.NullHandler"}},
           "loggers": {"django": {"handlers": ["discard"], "propagate": False}}}

INSTALLED_APPS += ["access_requests"]
ACCESS_OPEN = os.environ.get("AW_ACCESS_OPEN") == "1"
# Older Django packages qualify the original, closed gateway in CI.
# The open authority and its SQLite write transactions require Django 5.2.
from django import VERSION as DJANGO_VERSION
from django.core.exceptions import ImproperlyConfigured
if DJANGO_VERSION >= (5, 2):
    DATABASES["default"]["OPTIONS"] = {"transaction_mode": "IMMEDIATE", "timeout": 10}
elif ACCESS_OPEN:
    raise ImproperlyConfigured("L’ouverture des demandes nécessite Django 5.2.")
ACCESS_CONTACT = os.environ.get("AW_ACCESS_CONTACT", "")
ACCESS_RETENTION_DAYS = int(os.environ.get("AW_ACCESS_RETENTION_DAYS", "30"))
ACCESS_PENDING_LIMIT = int(os.environ.get("AW_ACCESS_PENDING_LIMIT", "200"))
ACCESS_ADMIN_HOURLY_LIMIT = int(os.environ.get("AW_ACCESS_ADMIN_HOURLY_LIMIT", "20"))
ACCESS_MAIL_HOURLY_LIMIT = int(os.environ.get("AW_ACCESS_MAIL_HOURLY_LIMIT", "40"))
ACCESS_RELAY = os.environ.get("AW_ACCESS_RELAY", "Relais à préciser par le responsable")
ACCESS_TRANSFERS = os.environ.get("AW_ACCESS_TRANSFERS", "Informations sur les transferts hors UE disponibles auprès du responsable.")
if min(ACCESS_MAIL_HOURLY_LIMIT, ACCESS_RETENTION_DAYS, ACCESS_PENDING_LIMIT, ACCESS_ADMIN_HOURLY_LIMIT) < 1:
    raise ImproperlyConfigured("Les limites d’accès doivent être positives.")
ACCESS_CONTROLLER = os.environ.get("AW_ACCESS_CONTROLLER", "")
ACCESS_LEGAL_BASIS = os.environ.get("AW_ACCESS_LEGAL_BASIS", "")
ACCESS_NOTIFY_ADMIN = os.environ.get("AW_ACCESS_NOTIFY_ADMIN", "1") == "1"
TEMPLATES[0]["OPTIONS"] = {"context_processors": ["access_requests.forms.access_context"]}
if ACCESS_OPEN:
    from django.core.validators import validate_email
    validate_email(ACCESS_CONTACT)
    if not ACCESS_CONTROLLER.strip() or not ACCESS_LEGAL_BASIS.strip():
        raise ImproperlyConfigured("Renseigner AW_ACCESS_CONTROLLER et AW_ACCESS_LEGAL_BASIS avant ouverture.")

# Only the network-enabled mail worker receives SMTP credentials.
smtp_file = Path(os.environ.get("CREDENTIALS_DIRECTORY", "/nonexistent")) / "smtp.json"
if smtp_file.is_file():
    import json
    from django.core.validators import validate_email
    smtp = json.loads(smtp_file.read_text())
    EMAIL_HOST = smtp["host"]
    EMAIL_PORT = int(smtp["port"])
    if smtp["tls"] not in ("starttls", "implicit"):
        raise ImproperlyConfigured("Mode TLS SMTP invalide.")
    EMAIL_USE_TLS = smtp["tls"] == "starttls"
    EMAIL_USE_SSL = smtp["tls"] == "implicit"
    EMAIL_HOST_USER = smtp["username"]
    EMAIL_HOST_PASSWORD = smtp["password"]
    DEFAULT_FROM_EMAIL = smtp["from"]
    ACCESS_ADMIN_EMAIL = smtp["admin"]
    validate_email(DEFAULT_FROM_EMAIL)
    validate_email(ACCESS_ADMIN_EMAIL)
    EMAIL_TIMEOUT = 5
DEFAULT_AUTO_FIELD = "django.db.models.AutoField"
TIME_ZONE = "Europe/Paris"
