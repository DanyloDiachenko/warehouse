from rest_framework import serializers

from inventory.serializers import ProductListSerializer

from .models import Order, OrderItem, Reservation


class ReservationSerializer(serializers.ModelSerializer):
    batch_received_at = serializers.DateTimeField(source='batch.received_at', read_only=True)

    class Meta:
        model = Reservation
        fields = ['id', 'batch', 'batch_received_at', 'quantity', 'created_at']


class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    product_sku = serializers.CharField(source='product.sku', read_only=True)
    product_barcode = serializers.CharField(source='product.barcode', read_only=True)
    is_picked = serializers.BooleanField(read_only=True)
    reservations = ReservationSerializer(many=True, read_only=True)

    class Meta:
        model = OrderItem
        fields = [
            'id', 'product', 'product_name', 'product_sku', 'product_barcode',
            'quantity_ordered', 'quantity_picked', 'is_picked', 'reservations',
        ]
        read_only_fields = ['id', 'quantity_picked']


class OrderItemCreateSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)


class OrderListSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source='created_by.username', read_only=True, default=None)
    assigned_to_username = serializers.CharField(source='assigned_to.username', read_only=True, default=None)
    items_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Order
        fields = [
            'id', 'number', 'status', 'created_by', 'created_by_username',
            'assigned_to', 'assigned_to_username', 'items_count',
            'created_at', 'updated_at',
        ]


class OrderDetailSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source='created_by.username', read_only=True, default=None)
    assigned_to_username = serializers.CharField(source='assigned_to.username', read_only=True, default=None)
    items = OrderItemSerializer(many=True, read_only=True)

    class Meta:
        model = Order
        fields = [
            'id', 'number', 'status', 'created_by', 'created_by_username',
            'assigned_to', 'assigned_to_username', 'items',
            'created_at', 'updated_at',
        ]


class OrderCreateSerializer(serializers.Serializer):
    items = OrderItemCreateSerializer(many=True, min_length=1)
    assigned_to = serializers.IntegerField(required=False, allow_null=True)

    def validate_assigned_to(self, value):
        if value is None:
            return None
        from accounts.models import User
        if not User.objects.filter(pk=value, role=User.Role.STOREKEEPER, is_active=True).exists():
            raise serializers.ValidationError('Обраного активного комірника не знайдено.')
        return value

    def validate_items(self, value):
        product_ids = [item['product_id'] for item in value]
        if len(product_ids) != len(set(product_ids)):
            raise serializers.ValidationError('Дублікати товарів у замовленні.')
        from inventory.models import Product
        existing = set(Product.objects.filter(
            pk__in=product_ids, is_archived=False,
        ).values_list('pk', flat=True))
        missing = set(product_ids) - existing
        if missing:
            raise serializers.ValidationError(f'Товари не знайдено: {missing}')
        return value


class OrderAssignSerializer(serializers.Serializer):
    assigned_to = serializers.IntegerField(allow_null=True)

    def validate_assigned_to(self, value):
        if value is None:
            return None
        from accounts.models import User
        if not User.objects.filter(pk=value, role=User.Role.STOREKEEPER, is_active=True).exists():
            raise serializers.ValidationError('Обраного активного комірника не знайдено.')
        return value


class PickItemSerializer(serializers.Serializer):
    order_item_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)
