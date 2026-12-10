#!/bin/sh
set -e

echo "Waiting for database..."
while ! python -c "
import socket
s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
s.settimeout(1)
s.connect(('${DB_HOST:-db}', int('${DB_PORT:-5432}')))
s.close()
" 2>/dev/null; do
    sleep 1
done

echo "Running migrations..."
python manage.py migrate --noinput

echo "Collecting static files..."
python manage.py collectstatic --noinput

echo "Creating default users if not exist..."
python manage.py shell -c "
from accounts.models import User
if not User.objects.filter(username='admin').exists():
    User.objects.create_superuser('admin', 'admin@warehouse.local', 'Admin123!', role='manager')
    print('Superuser admin created')
if not User.objects.filter(username='storekeeper1').exists():
    User.objects.create_user('storekeeper1', 'storekeeper@warehouse.local', 'Store123!', role='storekeeper')
    print('Storekeeper created')
"

echo "Loading seed data..."
python manage.py seed_data

exec "$@"
