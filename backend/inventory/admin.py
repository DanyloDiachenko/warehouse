from django.contrib import admin

from .models import Batch, Category, Product, StockMovement


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ['name', 'created_at']
    search_fields = ['name']


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ['name', 'sku', 'barcode', 'category', 'min_stock', 'is_archived']
    list_filter = ['category', 'is_archived']
    search_fields = ['name', 'sku', 'barcode']


@admin.register(Batch)
class BatchAdmin(admin.ModelAdmin):
    list_display = ['product', 'quantity_received', 'quantity_available', 'received_at', 'received_by']
    list_filter = ['received_at']


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ['product', 'movement_type', 'quantity', 'user', 'created_at']
    list_filter = ['movement_type', 'created_at']
    readonly_fields = [f.name for f in StockMovement._meta.fields]
