from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from inventory.models import Batch, Category, Product, StockMovement


class InventoryTests(APITestCase):
    def setUp(self):
        self.manager = User.objects.create_user(
            username='mgr_inv',
            password='Password123!',
            role=User.Role.MANAGER,
        )
        self.storekeeper = User.objects.create_user(
            username='sk_inv',
            password='Password123!',
            role=User.Role.STOREKEEPER,
        )
        self.category = Category.objects.create(name='Електроніка')
        self.product = Product.objects.create(
            name='Сканер',
            sku='SCN-01',
            barcode='4820001112223',
            category=self.category,
            min_stock=5,
        )

    def test_storekeeper_cannot_manage_products_or_write_off(self):
        self.client.force_authenticate(user=self.storekeeper)
        res = self.client.post('/api/inventory/products/', {
            'name': 'Новий',
            'sku': 'NEW-1',
            'barcode': '12345678',
            'category': self.category.pk,
            'min_stock': 1,
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        wo = self.client.post('/api/inventory/write-off/', {
            'product_id': self.product.pk,
            'quantity': 1,
            'reason': 'Брак',
        }, format='json')
        self.assertEqual(wo.status_code, status.HTTP_403_FORBIDDEN)

    def test_lookup_and_receive_stock(self):
        self.client.force_authenticate(user=self.storekeeper)
        lookup = self.client.post('/api/inventory/lookup/', {'barcode': '4820001112223'}, format='json')
        self.assertEqual(lookup.status_code, status.HTTP_200_OK)
        self.assertEqual(lookup.data['id'], self.product.pk)

        bad_qty = self.client.post('/api/inventory/receive/', {
            'product_id': self.product.pk,
            'quantity': -5,
        }, format='json')
        self.assertEqual(bad_qty.status_code, status.HTTP_400_BAD_REQUEST)

        rec = self.client.post('/api/inventory/receive/', {
            'product_id': self.product.pk,
            'quantity': 12,
        }, format='json')
        self.assertEqual(rec.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Batch.objects.filter(product=self.product).count(), 1)
        self.assertTrue(StockMovement.objects.filter(
            product=self.product, movement_type=StockMovement.MovementType.RECEIPT, quantity=12,
        ).exists())

    def test_write_off_and_archive_product_with_movements(self):
        self.client.force_authenticate(user=self.manager)
        self.client.post('/api/inventory/receive/', {'product_id': self.product.pk, 'quantity': 10}, format='json')

        over = self.client.post('/api/inventory/write-off/', {
            'product_id': self.product.pk,
            'quantity': 20,
            'reason': 'Нестача',
        }, format='json')
        self.assertEqual(over.status_code, status.HTTP_400_BAD_REQUEST)

        ok = self.client.post('/api/inventory/write-off/', {
            'product_id': self.product.pk,
            'quantity': 4,
            'reason': 'Пошкодження',
        }, format='json')
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.assertEqual(Batch.objects.get(product=self.product).quantity_available, 6)

        del_res = self.client.delete(f'/api/inventory/products/{self.product.pk}/')
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)
        self.product.refresh_from_db()
        self.assertTrue(self.product.is_archived)
