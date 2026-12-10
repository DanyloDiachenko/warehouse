from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from analytics.models import Alert
from inventory.models import Batch, Category, Product


class AnalyticsTests(APITestCase):
    def setUp(self):
        self.manager = User.objects.create_user(
            username='mgr_an',
            password='Password123!',
            role=User.Role.MANAGER,
        )
        self.storekeeper = User.objects.create_user(
            username='sk_an',
            password='Password123!',
            role=User.Role.STOREKEEPER,
        )
        cat = Category.objects.create(name='Кабель')
        self.product = Product.objects.create(
            name='HDMI 2м',
            sku='HDMI-2M',
            barcode='4820007771112',
            category=cat,
            min_stock=10,
        )
        Batch.objects.create(
            product=self.product,
            quantity_received=3,
            quantity_available=3,
            received_by=self.storekeeper,
        )

    def test_storekeeper_forbidden_on_analytics_and_reports(self):
        self.client.force_authenticate(user=self.storekeeper)
        self.assertEqual(self.client.get('/api/analytics/dashboard/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get('/api/analytics/reports/stock/excel/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get('/api/analytics/reports/stock/pdf/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get('/api/analytics/reports/movements/pdf/').status_code, status.HTTP_403_FORBIDDEN)

    def test_dashboard_low_stock_and_reports(self):
        self.client.force_authenticate(user=self.manager)

        check_res = self.client.post('/api/analytics/alerts/check/')
        self.assertEqual(check_res.status_code, status.HTTP_200_OK)
        self.assertEqual(Alert.objects.filter(product=self.product, is_read=False).count(), 1)

        dash = self.client.get('/api/analytics/dashboard/')
        self.assertEqual(dash.status_code, status.HTTP_200_OK)
        self.assertEqual(dash.data['unread_alerts'], 1)
        self.assertEqual(len(dash.data['low_stock_products']), 1)

        self.assertEqual(self.client.get('/api/analytics/reports/stock/excel/').status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get('/api/analytics/reports/stock/pdf/').status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get('/api/analytics/reports/movements/excel/').status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get('/api/analytics/reports/movements/pdf/').status_code, status.HTTP_200_OK)
