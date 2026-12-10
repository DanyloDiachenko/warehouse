from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    class Role(models.TextChoices):
        MANAGER = 'manager', 'Менеджер'
        STOREKEEPER = 'storekeeper', 'Комірник'

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.STOREKEEPER,
    )

    class Meta:
        db_table = 'users'

    @property
    def is_manager(self):
        return self.role == self.Role.MANAGER

    @property
    def is_storekeeper(self):
        return self.role == self.Role.STOREKEEPER


class AuditLog(models.Model):
    class Action(models.TextChoices):
        LOGIN = 'login', 'Вхід'
        LOGIN_FAILED = 'login_failed', 'Невдала спроба входу'
        LOGOUT = 'logout', 'Вихід'
        USER_CREATED = 'user_created', 'Створення користувача'
        USER_UPDATED = 'user_updated', 'Оновлення користувача'
        USER_BLOCKED = 'user_blocked', 'Блокування користувача'
        USER_UNBLOCKED = 'user_unblocked', 'Розблокування користувача'
        PASSWORD_RESET = 'password_reset', 'Скидання паролю'
        PRODUCT_CREATED = 'product_created', 'Створення товару'
        PRODUCT_UPDATED = 'product_updated', 'Оновлення товару'
        PRODUCT_ARCHIVED = 'product_archived', 'Архівування товару'
        STOCK_RECEIVED = 'stock_received', 'Приймання товару'
        STOCK_WRITE_OFF = 'stock_write_off', 'Списання товару'
        ORDER_CREATED = 'order_created', 'Створення замовлення'
        ORDER_STATUS_CHANGED = 'order_status_changed', 'Зміна статусу замовлення'
        ORDER_SHIPPED = 'order_shipped', 'Відвантаження'
        ITEM_PICKED = 'item_picked', 'Збір позиції'

    user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        related_name='audit_logs',
    )
    action = models.CharField(max_length=50, choices=Action.choices)
    entity_type = models.CharField(max_length=50, blank=True)
    entity_id = models.PositiveIntegerField(null=True, blank=True)
    details = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = 'audit_log'
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['action', 'created_at']),
            models.Index(fields=['user', 'created_at']),
        ]
