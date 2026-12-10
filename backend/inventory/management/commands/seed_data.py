import json
import os
import tempfile

from django.core.management import call_command
from django.core.management.base import BaseCommand

from accounts.models import User
from inventory.models import Category

USER_FK_FIELDS = ('user', 'received_by', 'created_by', 'assigned_to')


class Command(BaseCommand):
    help = 'Load seed data from fixtures/seed_data.json'

    def handle(self, *args, **options):
        if Category.objects.exists():
            self.stdout.write('Seed data already loaded, skipping.')
            return

        fixture_path = os.path.join(
            os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))),
            'fixtures',
            'seed_data.json',
        )
        if not os.path.exists(fixture_path):
            self.stdout.write(f'Fixture not found: {fixture_path}')
            return

        admin = User.objects.filter(role='manager').first()
        keeper = User.objects.filter(role='storekeeper').first()

        with open(fixture_path) as f:
            data = json.load(f)

        for item in data:
            if item.get('model') == 'accounts.user':
                data.remove(item)

        for item in data:
            fields = item.get('fields', {})
            for fk in USER_FK_FIELDS:
                if fk in fields and fields[fk] is not None:
                    fields[fk] = keeper.pk if keeper else (admin.pk if admin else None)
                    if fk in ('created_by',) and admin:
                        fields[fk] = admin.pk

        fd, tmp_path = tempfile.mkstemp(suffix='.json')
        try:
            with os.fdopen(fd, 'w') as f:
                json.dump(data, f)
            call_command('loaddata', tmp_path, verbosity=1)
        finally:
            os.unlink(tmp_path)

        self.stdout.write('Seed data loaded successfully.')
