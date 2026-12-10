from django.core.management.base import BaseCommand

from accounts.models import User
from inventory.models import Category, Product
from inventory.services import receive_stock
from orders.models import Order
from orders.services import create_order


class Command(BaseCommand):
    help = 'Create demo storekeeper, categories, products, batches, and sample order.'

    def handle(self, *args, **options):
        manager, _ = User.objects.get_or_create(
            username='admin',
            defaults={
                'email': 'admin@warehouse.local',
                'first_name': 'Олена',
                'last_name': 'Коваленко',
                'role': User.Role.MANAGER,
                'is_staff': True,
                'is_superuser': True,
            },
        )
        if not manager.has_usable_password():
            manager.set_password('Admin123!')
            manager.save()

        storekeeper, created = User.objects.get_or_create(
            username='komirnyk',
            defaults={
                'email': 'komirnyk@warehouse.local',
                'first_name': 'Петро',
                'last_name': 'Іваненко',
                'role': User.Role.STOREKEEPER,
            },
        )
        if created:
            storekeeper.set_password('Store123!')
            storekeeper.save()

        cat_peripherals, _ = Category.objects.get_or_create(
            name='Периферія',
            defaults={'description': 'Клавіатури, миші, аксесуари'},
        )
        cat_monitors, _ = Category.objects.get_or_create(
            name='Монітори',
            defaults={'description': 'Офісні та ігрові монітори'},
        )
        cat_network, _ = Category.objects.get_or_create(
            name='Мережеве обладнання',
            defaults={'description': 'Роутери, комутатори, кабелі'},
        )

        demo_products = [
            ('Клавіатура Logitech K120', 'KB-LOG-120', '4820000001011', cat_peripherals, 10, 25),
            ('Мишка Logitech B100', 'MS-LOG-100', '4820000001028', cat_peripherals, 10, 4),
            ('Монітор Dell 24" P2422H', 'MN-DEL-2422', '4820000002018', cat_monitors, 5, 8),
            ('Роутер MikroTik hAP ac2', 'NW-MIK-AC2', '4820000003015', cat_network, 6, 12),
        ]

        created_products = []
        for name, sku, barcode, category, min_stock, initial_qty in demo_products:
            product, p_created = Product.objects.get_or_create(
                sku=sku,
                defaults={
                    'name': name,
                    'barcode': barcode,
                    'category': category,
                    'min_stock': min_stock,
                },
            )
            if p_created:
                receive_stock(product, initial_qty, storekeeper)
            created_products.append(product)

        if not Order.objects.exists() and len(created_products) >= 2:
            create_order(
                [
                    {'product_id': created_products[0].pk, 'quantity': 3},
                    {'product_id': created_products[1].pk, 'quantity': 2},
                ],
                manager,
                assigned_to_id=storekeeper.pk,
            )

        self.stdout.write(self.style.SUCCESS('Демо-дані успішно створено.'))
