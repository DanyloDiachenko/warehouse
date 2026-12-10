from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    BarcodeLookupView,
    CategoryViewSet,
    ProductViewSet,
    ReceiveStockView,
    StockMovementListView,
    WriteOffView,
)

router = DefaultRouter()
router.register(r'categories', CategoryViewSet, basename='category')
router.register(r'products', ProductViewSet, basename='product')

urlpatterns = [
    path('lookup/', BarcodeLookupView.as_view(), name='barcode_lookup'),
    path('receive/', ReceiveStockView.as_view(), name='receive_stock'),
    path('write-off/', WriteOffView.as_view(), name='write_off'),
    path('movements/', StockMovementListView.as_view(), name='stock_movements'),
    path('', include(router.urls)),
]
