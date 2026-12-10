from django.contrib import admin

from .models import Alert


@admin.register(Alert)
class AlertAdmin(admin.ModelAdmin):
    list_display = ['product', 'alert_type', 'is_read', 'created_at']
    list_filter = ['alert_type', 'is_read']
    search_fields = ['product__name', 'product__sku']
