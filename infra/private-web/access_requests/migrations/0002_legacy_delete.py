from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("access_requests", "0001_initial"), ("auth", "0012_alter_user_first_name_max_length")]
    operations = [
        migrations.RunSQL(
            """CREATE TRIGGER aw_access_legacy_remove BEFORE DELETE ON auth_user BEGIN
               DELETE FROM access_requests_notice WHERE application_id IN
                   (SELECT id FROM access_requests_application WHERE user_id = OLD.id);
               DELETE FROM access_requests_application WHERE user_id = OLD.id;
               DELETE FROM access_requests_decision WHERE user_id = OLD.id;
               END""",
            "DROP TRIGGER aw_access_legacy_remove",
        ),
        migrations.RunSQL(
            "CREATE UNIQUE INDEX aw_access_email ON auth_user(lower(email)) WHERE email <> ''",
            "DROP INDEX aw_access_email",
        ),
    ]
