from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import AuditLog, User


class AccountsTests(APITestCase):
    def setUp(self):
        self.manager = User.objects.create_user(
            username='mgr',
            email='mgr@test.local',
            password='Password123!',
            role=User.Role.MANAGER,
        )
        self.storekeeper = User.objects.create_user(
            username='sk',
            email='sk@test.local',
            password='Password123!',
            role=User.Role.STOREKEEPER,
        )

    def test_login_and_me(self):
        res = self.client.post('/api/auth/login/', {
            'username': 'mgr',
            'password': 'Password123!',
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('access', res.data)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        me = self.client.get('/api/auth/me/')
        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertEqual(me.data['role'], 'manager')
        self.assertTrue(AuditLog.objects.filter(action=AuditLog.Action.LOGIN, user=self.manager).exists())

    def test_storekeeper_forbidden_on_users_and_audit(self):
        self.client.force_authenticate(user=self.storekeeper)
        self.assertEqual(self.client.get('/api/auth/users/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get('/api/auth/audit-log/').status_code, status.HTTP_403_FORBIDDEN)

    def test_manager_can_create_block_and_reset_password(self):
        self.client.force_authenticate(user=self.manager)
        create_res = self.client.post('/api/auth/users/', {
            'username': 'worker2',
            'email': 'w2@test.local',
            'first_name': 'Іван',
            'last_name': 'Тест',
            'role': 'storekeeper',
            'password': 'StrongPass123',
        }, format='json')
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        uid = create_res.data['id']

        block_res = self.client.patch(f'/api/auth/users/{uid}/', {'is_active': False}, format='json')
        self.assertEqual(block_res.status_code, status.HTTP_200_OK)
        self.assertFalse(User.objects.get(pk=uid).is_active)

        reset_res = self.client.post(f'/api/auth/users/{uid}/reset-password/', {
            'new_password': 'NewStrongPass123',
        }, format='json')
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)
        user = User.objects.get(pk=uid)
        self.assertTrue(user.check_password('NewStrongPass123'))
        self.assertTrue(AuditLog.objects.filter(action=AuditLog.Action.USER_BLOCKED).exists())
        self.assertTrue(AuditLog.objects.filter(action=AuditLog.Action.PASSWORD_RESET).exists())

    def test_delete_user_forbidden(self):
        self.client.force_authenticate(user=self.manager)
        res = self.client.delete(f'/api/auth/users/{self.storekeeper.pk}/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
