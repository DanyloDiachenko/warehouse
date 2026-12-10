from django.conf import settings
from django.db import models


class Order(models.Model):
    class Status(models.TextChoices):
        NEW = 'new', 'Нове'
        RESERVED = 'reserved', 'Зарезервовано'
        PICKING = 'picking', 'Комплектація'
        READY = 'ready', 'Готово до відвантаження'
        SHIPPED = 'shipped', 'Відвантажено'
        SHORTAGE = 'shortage', 'Нестача залишків'
        CANCELLED = 'cancelled', 'Скасовано'

    number = models.CharField(max_length=50, unique=True)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.NEW,
        db_index=True,
    )
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='assigned_orders',
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_orders',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'orders'
        ordering = ['-created_at']

    def __str__(self):
        return f'Замовлення {self.number}'

    def save(self, *args, **kwargs):
        if not self.number:
            from django.utils import timezone
            ts = timezone.now().strftime('%Y%m%d%H%M%S')
            self.number = f'ORD-{ts}-{Order.objects.count() + 1}'
        super().save(*args, **kwargs)


class OrderItem(models.Model):
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name='items',
    )
    product = models.ForeignKey(
        'inventory.Product',
        on_delete=models.PROTECT,
        related_name='order_items',
    )
    quantity_ordered = models.PositiveIntegerField()
    quantity_picked = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = 'order_items'
        unique_together = ['order', 'product']

    @property
    def is_picked(self):
        return self.quantity_picked >= self.quantity_ordered


class Reservation(models.Model):
    order_item = models.ForeignKey(
        OrderItem,
        on_delete=models.CASCADE,
        related_name='reservations',
    )
    batch = models.ForeignKey(
        'inventory.Batch',
        on_delete=models.CASCADE,
        related_name='reservations',
    )
    quantity = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'reservations'
