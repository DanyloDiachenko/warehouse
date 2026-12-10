from django.urls import path

from .views import (
    OrderAssignView,
    OrderCancelView,
    OrderDetailView,
    OrderListCreateView,
    OrderShipView,
    PickItemView,
)

urlpatterns = [
    path('', OrderListCreateView.as_view(), name='order_list_create'),
    path('<int:pk>/', OrderDetailView.as_view(), name='order_detail'),
    path('<int:pk>/assign/', OrderAssignView.as_view(), name='order_assign'),
    path('<int:pk>/ship/', OrderShipView.as_view(), name='order_ship'),
    path('<int:pk>/cancel/', OrderCancelView.as_view(), name='order_cancel'),
    path('<int:pk>/pick/', PickItemView.as_view(), name='order_pick'),
]
