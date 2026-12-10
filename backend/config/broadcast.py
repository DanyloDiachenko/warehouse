from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer


def broadcast_inventory_update(event_type, product_id, data):
    channel_layer = get_channel_layer()
    async_to_sync(channel_layer.group_send)(
        'inventory_updates',
        {
            'type': 'inventory.update',
            'data': {
                'event': event_type,
                'product_id': product_id,
                **data,
            },
        },
    )


def broadcast_order_update(event_type, order_id, data):
    channel_layer = get_channel_layer()
    async_to_sync(channel_layer.group_send)(
        'orders_updates',
        {
            'type': 'order.update',
            'data': {
                'event': event_type,
                'order_id': order_id,
                **data,
            },
        },
    )


def broadcast_alert(alert_type, product_id, data):
    channel_layer = get_channel_layer()
    async_to_sync(channel_layer.group_send)(
        'alerts_updates',
        {
            'type': 'alert.update',
            'data': {
                'event': 'new_alert',
                'alert_type': alert_type,
                'product_id': product_id,
                **data,
            },
        },
    )
