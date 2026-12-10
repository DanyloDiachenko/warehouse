from django.db import transaction
from django.db.models import F

from config.broadcast import broadcast_inventory_update

from .models import Batch, Product, StockMovement


class InsufficientStockError(Exception):
    pass


def receive_stock(product, quantity, user):
    with transaction.atomic():
        batch = Batch.objects.create(
            product=product,
            quantity_received=quantity,
            quantity_available=quantity,
            received_by=user,
        )
        StockMovement.objects.create(
            product=product,
            batch=batch,
            movement_type=StockMovement.MovementType.RECEIPT,
            quantity=quantity,
            user=user,
        )
    broadcast_inventory_update('stock_received', product.pk, {
        'product_name': product.name, 'quantity': quantity,
    })
    return batch


def write_off_stock(product, quantity, reason, user):
    with transaction.atomic():
        batches = (
            Batch.objects
            .filter(product=product, quantity_available__gt=0)
            .select_for_update()
            .order_by('received_at')
        )
        remaining = quantity
        total_available = sum(b.quantity_available for b in batches)
        if total_available < quantity:
            raise InsufficientStockError(
                f'Недостатньо залишків. Доступно: {total_available}, запитано: {quantity}'
            )
        for batch in batches:
            if remaining <= 0:
                break
            take = min(batch.quantity_available, remaining)
            batch.quantity_available = F('quantity_available') - take
            batch.save(update_fields=['quantity_available'])
            StockMovement.objects.create(
                product=product,
                batch=batch,
                movement_type=StockMovement.MovementType.WRITE_OFF,
                quantity=take,
                reason=reason,
                user=user,
            )
            remaining -= take
    broadcast_inventory_update('stock_written_off', product.pk, {
        'product_name': product.name, 'quantity': quantity,
    })
