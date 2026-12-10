from django.urls import path

from analytics.consumers import AlertsConsumer
from inventory.consumers import InventoryConsumer
from orders.consumers import OrdersConsumer

websocket_urlpatterns = [
    path('ws/inventory/', InventoryConsumer.as_asgi()),
    path('ws/orders/', OrdersConsumer.as_asgi()),
    path('ws/alerts/', AlertsConsumer.as_asgi()),
]
