from django.contrib import admin

from .models import Order, OrderItem, Reservation


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ['product', 'quantity_ordered', 'quantity_picked']


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ['number', 'status', 'created_by', 'assigned_to', 'created_at']
    list_filter = ['status', 'created_at']
    search_fields = ['number']
    inlines = [OrderItemInline]


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = ['order', 'product', 'quantity_ordered', 'quantity_picked']


@admin.register(Reservation)
class ReservationAdmin(admin.ModelAdmin):
    list_display = ['order_item', 'batch', 'quantity', 'created_at']
    readonly_fields = [f.name for f in Reservation._meta.fields]
