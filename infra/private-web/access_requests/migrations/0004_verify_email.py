from django.db import migrations, models


def require_confirmation(apps, schema_editor):
    applications = apps.get_model("access_requests", "Application")
    notices = apps.get_model("access_requests", "Notice")
    pending = applications.objects.filter(state="pending")
    users = list(pending.values_list("user_id", flat=True))
    notices.objects.filter(user_id__in=users, kind__in=("received", "pending")).delete()
    notices.objects.bulk_create([notices(user_id=user, kind="verify") for user in users])
    pending.update(state="unverified")


class Migration(migrations.Migration):
    dependencies = [("access_requests", "0003_notice_user")]
    operations = [
        migrations.AddField("application", "token_digest", models.CharField(max_length=64, null=True)),
        # Only the ORM default changes. Rebuilding the table would invalidate the legacy delete trigger.
        migrations.SeparateDatabaseAndState(state_operations=[
            migrations.AlterField("application", "state", models.CharField(default="unverified", max_length=10)),
        ]),
        migrations.RunPython(require_confirmation),
    ]
