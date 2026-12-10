from django.db import models


class Alert(models.Model):
    class AlertType(models.TextChoices):
        LOW_STOCK = 'low_stock', 'Низький залишок'
        OUT_OF_STOCK = 'out_of_stock', 'Немає в наявності'

    product = models.ForeignKey(
        'inventory.Product',
        on_delete=models.CASCADE,
        related_name='alerts',
    )
    alert_type = models.CharField(max_length=20, choices=AlertType.choices)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'alerts'
        ordering = ['-created_at']
