from django.db import transaction
from django.db.models import F

from accounts.models import AuditLog
from accounts.services import get_client_ip, log_action
from config.broadcast import broadcast_order_update
from inventory.models import Batch, StockMovement

from .models import Order, OrderItem, Reservation


class ReservationError(Exception):
    pass


def create_order(items_data, user, request=None, assigned_to_id=None):
    """Create order and attempt FIFO reservation for all items."""
    with transaction.atomic():
        order = Order.objects.create(created_by=user, assigned_to_id=assigned_to_id)
        shortage = False

        for item_data in items_data:
            product_id = item_data['product_id']
            quantity = item_data['quantity']
            oi = OrderItem.objects.create(
                order=order,
                product_id=product_id,
                quantity_ordered=quantity,
            )
            reserved = _reserve_fifo(oi, quantity, user, order)
            if reserved < quantity:
                shortage = True

        if shortage:
            order.status = Order.Status.SHORTAGE
        else:
            order.status = Order.Status.RESERVED
        order.save(update_fields=['status'])

        ip = get_client_ip(request) if request else ''
        log_action(
            user=user,
            action=AuditLog.Action.ORDER_CREATED,
            entity_type='Order',
            entity_id=order.pk,
            details={'number': order.number, 'status': order.status, 'items': len(items_data)},
            ip_address=ip,
        )
    broadcast_order_update('order_created', order.pk, {
        'number': order.number, 'status': order.status,
    })
    return order


def _reserve_fifo(order_item, quantity, user, order):
    """Reserve stock FIFO from oldest batches. Returns quantity actually reserved."""
    batches = (
        Batch.objects
        .filter(product=order_item.product, quantity_available__gt=0)
        .select_for_update()
        .order_by('received_at')
    )
    remaining = quantity
    for batch in batches:
        if remaining <= 0:
            break
        take = min(batch.quantity_available, remaining)
        batch.quantity_available = F('quantity_available') - take
        batch.save(update_fields=['quantity_available'])
        Reservation.objects.create(
            order_item=order_item,
            batch=batch,
            quantity=take,
        )
        StockMovement.objects.create(
            product=order_item.product,
            batch=batch,
            movement_type=StockMovement.MovementType.RESERVATION,
            quantity=take,
            user=user,
            order=order,
        )
        remaining -= take
    return quantity - remaining


def pick_item(order_item, quantity, user, request=None):
    """Mark quantity as picked for an order item."""
    with transaction.atomic():
        oi = OrderItem.objects.select_for_update().get(pk=order_item.pk)
        max_pickable = oi.quantity_ordered - oi.quantity_picked
        if quantity > max_pickable:
            raise ReservationError(
                f'Можна зібрати максимум {max_pickable} одиниць.'
            )
        oi.quantity_picked = F('quantity_picked') + quantity
        oi.save(update_fields=['quantity_picked'])

        order = oi.order
        order.refresh_from_db()
        if order.status == Order.Status.RESERVED:
            order.status = Order.Status.PICKING
            order.save(update_fields=['status'])

        oi.refresh_from_db()
        all_picked = all(
            i.is_picked for i in order.items.all()
        )
        if all_picked:
            order.status = Order.Status.READY
            order.save(update_fields=['status'])

        ip = get_client_ip(request) if request else ''
        log_action(
            user=user,
            action=AuditLog.Action.ITEM_PICKED,
            entity_type='OrderItem',
            entity_id=oi.pk,
            details={'order': order.number, 'quantity': quantity},
            ip_address=ip,
        )
    broadcast_order_update('item_picked', order.pk, {
        'number': order.number, 'status': order.status,
    })


def ship_order(order, user, request=None):
    """Ship order: convert reservations to shipments."""
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if order.status != Order.Status.READY:
            raise ReservationError('Замовлення не готове до відвантаження.')

        for oi in order.items.prefetch_related('reservations__batch').all():
            for res in oi.reservations.all():
                StockMovement.objects.create(
                    product=oi.product,
                    batch=res.batch,
                    movement_type=StockMovement.MovementType.SHIPMENT,
                    quantity=res.quantity,
                    user=user,
                    order=order,
                )

        order.status = Order.Status.SHIPPED
        order.save(update_fields=['status'])

        ip = get_client_ip(request) if request else ''
        log_action(
            user=user,
            action=AuditLog.Action.ORDER_SHIPPED,
            entity_type='Order',
            entity_id=order.pk,
            details={'number': order.number},
            ip_address=ip,
        )
    broadcast_order_update('order_shipped', order.pk, {
        'number': order.number, 'status': 'shipped',
    })


def cancel_order(order, user, request=None):
    """Cancel order: release all reservations back to batches."""
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if order.status in (Order.Status.SHIPPED, Order.Status.CANCELLED):
            raise ReservationError('Неможливо скасувати це замовлення.')

        for oi in order.items.prefetch_related('reservations__batch').all():
            for res in oi.reservations.select_for_update().all():
                res.batch.quantity_available = F('quantity_available') + res.quantity
                res.batch.save(update_fields=['quantity_available'])
                StockMovement.objects.create(
                    product=oi.product,
                    batch=res.batch,
                    movement_type=StockMovement.MovementType.CANCELLATION,
                    quantity=res.quantity,
                    user=user,
                    order=order,
                )
            oi.reservations.all().delete()

        order.status = Order.Status.CANCELLED
        order.save(update_fields=['status'])

        ip = get_client_ip(request) if request else ''
        log_action(
            user=user,
            action=AuditLog.Action.ORDER_STATUS_CHANGED,
            entity_type='Order',
            entity_id=order.pk,
            details={'number': order.number, 'new_status': 'cancelled'},
            ip_address=ip,
        )
    broadcast_order_update('order_cancelled', order.pk, {
        'number': order.number, 'status': 'cancelled',
    })


def assign_order(order, assigned_to_id, user, request=None):
    """Assign order picking list to a storekeeper."""
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        order.assigned_to_id = assigned_to_id
        order.save(update_fields=['assigned_to', 'updated_at'])

        ip = get_client_ip(request) if request else ''
        log_action(
            user=user,
            action=AuditLog.Action.ORDER_STATUS_CHANGED,
            entity_type='Order',
            entity_id=order.pk,
            details={'number': order.number, 'assigned_to': assigned_to_id},
            ip_address=ip,
        )
    broadcast_order_update('order_assigned', order.pk, {
        'number': order.number, 'assigned_to': assigned_to_id,
    })
    return order
