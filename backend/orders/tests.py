from datetime import timedelta

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from inventory.models import Batch, Category, Product
from orders.models import Order


class OrdersFIFOTests(APITestCase):
    def setUp(self):
        self.manager = User.objects.create_user(
            username='mgr_ord',
            password='Password123!',
            role=User.Role.MANAGER,
        )
        self.storekeeper = User.objects.create_user(
            username='sk_ord',
            password='Password123!',
            role=User.Role.STOREKEEPER,
        )
        self.other_sk = User.objects.create_user(
            username='sk_other',
            password='Password123!',
            role=User.Role.STOREKEEPER,
        )
        cat = Category.objects.create(name='Офіс')
        self.product = Product.objects.create(
            name='Папір А4',
            sku='PPR-A4',
            barcode='4820009990001',
            category=cat,
            min_stock=5,
        )
        self.old_batch = Batch.objects.create(
            product=self.product,
            quantity_received=5,
            quantity_available=5,
            received_by=self.storekeeper,
        )
        Batch.objects.filter(pk=self.old_batch.pk).update(
            received_at=timezone.now() - timedelta(days=5),
        )
        self.new_batch = Batch.objects.create(
            product=self.product,
            quantity_received=10,
            quantity_available=10,
            received_by=self.storekeeper,
        )

    def test_fifo_reservation_pick_and_ship_flow(self):
        self.client.force_authenticate(user=self.manager)
        create_res = self.client.post('/api/orders/', {
            'items': [{'product_id': self.product.pk, 'quantity': 7}],
            'assigned_to': self.storekeeper.pk,
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        order_id = create_res.data['id']
        self.assertEqual(create_res.data['status'], Order.Status.RESERVED)
        self.assertEqual(create_res.data['assigned_to'], self.storekeeper.pk)
        self.assertEqual(create_res.data['items'][0]['product_barcode'], '4820009990001')

        self.old_batch.refresh_from_db()
        self.new_batch.refresh_from_db()
        self.assertEqual(self.old_batch.quantity_available, 0)
        self.assertEqual(self.new_batch.quantity_available, 8)

        self.client.force_authenticate(user=self.other_sk)
        other_list = self.client.get('/api/orders/')
        self.assertEqual(other_list.data['count'], 0)

        self.client.force_authenticate(user=self.storekeeper)
        sk_list = self.client.get('/api/orders/?assigned_to=me')
        self.assertEqual(sk_list.data['count'], 1)

        item_id = create_res.data['items'][0]['id']
        pick_res = self.client.post(f'/api/orders/{order_id}/pick/', {
            'order_item_id': item_id,
            'quantity': 7,
        }, format='json')
        self.assertEqual(pick_res.status_code, status.HTTP_200_OK)
        self.assertEqual(Order.objects.get(pk=order_id).status, Order.Status.READY)

        forbidden_ship = self.client.post(f'/api/orders/{order_id}/ship/')
        self.assertEqual(forbidden_ship.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.manager)
        ship_res = self.client.post(f'/api/orders/{order_id}/ship/')
        self.assertEqual(ship_res.status_code, status.HTTP_200_OK)
        self.assertEqual(Order.objects.get(pk=order_id).status, Order.Status.SHIPPED)

    def test_shortage_and_cancel_restores_batches(self):
        self.client.force_authenticate(user=self.manager)
        shortage_res = self.client.post('/api/orders/', {
            'items': [{'product_id': self.product.pk, 'quantity': 20}],
        }, format='json')
        self.assertEqual(shortage_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(shortage_res.data['status'], Order.Status.SHORTAGE)

        cancel_res = self.client.post(f"/api/orders/{shortage_res.data['id']}/cancel/")
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        self.old_batch.refresh_from_db()
        self.new_batch.refresh_from_db()
        self.assertEqual(self.old_batch.quantity_available, 5)
        self.assertEqual(self.new_batch.quantity_available, 10)
