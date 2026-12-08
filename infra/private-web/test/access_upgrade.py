"""Upgrade an old, populated registry and repeat terminal removal after rollback."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as directory:
    tmp = Path(directory)
    (tmp / "key").write_text(os.urandom(40).hex())
    (tmp / "legacy.py").write_text("from settings import *\nINSTALLED_APPS = INSTALLED_APPS[:-1]\n")
    env = dict(os.environ, PRIVATE_WEB_STATE=directory, PYTHONPATH=os.pathsep.join([str(HERE), directory]),
               DJANGO_SETTINGS_MODULE="legacy")

    def run(*args, **kwargs):
        return subprocess.run([sys.executable, *args], env=env, cwd=HERE, check=True, **kwargs)

    run("-m", "django", "migrate", "--noinput", "--verbosity", "0")
    run("-m", "django", "shell", "-c",
        "from django.contrib.auth.models import User; User.objects.create_user('legacy')")
    env["DJANGO_SETTINGS_MODULE"] = "settings"
    run("-m", "django", "migrate", "access_requests", "0002", "--noinput", "--verbosity", "0")
    run("-m", "django", "shell", "-c",
        "from django.db import connection; from django.db.migrations.executor import MigrationExecutor; "
        "apps=MigrationExecutor(connection).loader.project_state([('access_requests','0002_legacy_delete')]).apps; "
        "user=apps.get_model('auth','User').objects.get(username='legacy'); "
        "app=apps.get_model('access_requests','Application').objects.create(user=user); "
        "apps.get_model('access_requests','Notice').objects.create(application=app, kind='pending')")
    run("-m", "django", "migrate", "--noinput", "--verbosity", "0")
    run("-m", "django", "migrate", "--check")
    run("-m", "django", "makemigrations", "--check", "--dry-run")
    run("-m", "django", "shell", "-c",
        "from access_requests.models import Notice; n=Notice.objects.get(); assert n.user.username == 'legacy' and n.kind == 'verify'; assert n.user.application.state == 'unverified'")
    try:
        run("accounts.py", "staff", "legacy", stdin=subprocess.DEVNULL, capture_output=True)
    except subprocess.CalledProcessError as error:
        assert b"terminal" in error.stderr
    else:
        raise AssertionError("Staff granted outside a private terminal")
    env["DJANGO_SETTINGS_MODULE"] = "legacy"
    run("accounts.py", "remove", "legacy")
    env["DJANGO_SETTINGS_MODULE"] = "settings"
    run("-m", "django", "shell", "-c",
        "from access_requests.models import *; assert not Notice.objects.exists(); "
        "assert not Application.objects.exists(); assert not User.objects.create_user('legacy').is_staff")
