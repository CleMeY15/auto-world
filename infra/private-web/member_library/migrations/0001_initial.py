import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        # SQLite table rebuilds in earlier auth migrations would drop the trigger.
        ("auth", "0012_alter_user_first_name_max_length"),
    ]

    operations = [
        migrations.CreateModel(
            name='Collection',
            fields=[
                ('owner', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, primary_key=True, serialize=False, to=settings.AUTH_USER_MODEL)),
                ('format', models.PositiveSmallIntegerField(default=1)),
                ('revision', models.PositiveBigIntegerField()),
                ('document', models.JSONField()),
            ],
        ),
        # The previous release deletes users with a registry that cannot see this model.
        migrations.RunSQL(
            "CREATE TRIGGER member_library_revoke BEFORE DELETE ON auth_user "
            "BEGIN DELETE FROM member_library_collection WHERE owner_id = OLD.id; END",
            "DROP TRIGGER member_library_revoke",
        ),
    ]
