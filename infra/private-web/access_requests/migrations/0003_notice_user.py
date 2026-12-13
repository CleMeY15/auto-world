from django.db import migrations, models
import django.db.models.deletion


def assign_users(apps, schema_editor):
    notice = apps.get_model("access_requests", "Notice")
    application = apps.get_model("access_requests", "Application")
    notice.objects.update(user_id=models.Subquery(
        application.objects.filter(pk=models.OuterRef("application_id")).values("user_id")[:1]
    ))


class Migration(migrations.Migration):
    dependencies = [("access_requests", "0002_legacy_delete")]
    operations = [
        migrations.RunSQL("DROP TRIGGER aw_access_legacy_remove"),
        migrations.AddField("notice", "user", models.ForeignKey(
            to="auth.user", null=True, related_name="access_notices", on_delete=django.db.models.deletion.CASCADE)),
        migrations.RunPython(assign_users),
        migrations.RemoveField("notice", "application"),
        migrations.AlterField("notice", "user", models.ForeignKey(
            to="auth.user", related_name="access_notices", on_delete=django.db.models.deletion.CASCADE)),
        migrations.RunSQL("""CREATE TRIGGER aw_access_legacy_remove BEFORE DELETE ON auth_user BEGIN
            DELETE FROM access_requests_notice WHERE user_id = OLD.id;
            DELETE FROM access_requests_application WHERE user_id = OLD.id;
            DELETE FROM access_requests_decision WHERE user_id = OLD.id;
            END"""),
    ]
