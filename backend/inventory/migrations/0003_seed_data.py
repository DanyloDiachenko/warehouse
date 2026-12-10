import os
from django.core.management import call_command
from django.db import migrations


def load_fixture(apps, schema_editor):
    fixture_path = os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(__file__))),
        'fixtures',
        'seed_data.json',
    )
    call_command('loaddata', fixture_path, verbosity=0)


def unload_fixture(apps, schema_editor):
    apps.get_model('accounts', 'AuditLog').objects.all().delete()
    apps.get_model('analytics', 'Alert').objects.all().delete()
    apps.get_model('orders', 'Reservation').objects.all().delete()
    apps.get_model('orders', 'OrderItem').objects.all().delete()
    apps.get_model('orders', 'Order').objects.all().delete()
    apps.get_model('inventory', 'StockMovement').objects.all().delete()
    apps.get_model('inventory', 'Batch').objects.all().delete()
    apps.get_model('inventory', 'Product').objects.all().delete()
    apps.get_model('inventory', 'Category').objects.all().delete()


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0002_initial'),
        ('orders', '0001_initial'),
        ('analytics', '0002_initial'),
        ('accounts', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(load_fixture, unload_fixture),
    ]
