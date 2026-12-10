from rest_framework import serializers

from .models import Batch, Category, Product, StockMovement


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ['id', 'name', 'description', 'created_at']
        read_only_fields = ['id', 'created_at']


class BatchSerializer(serializers.ModelSerializer):
    received_by_username = serializers.CharField(
        source='received_by.username', read_only=True, default=None,
    )

    class Meta:
        model = Batch
        fields = [
            'id', 'product', 'quantity_received', 'quantity_available',
            'received_at', 'received_by', 'received_by_username',
        ]
        read_only_fields = ['id', 'received_at', 'received_by']


class ProductListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    total_available = serializers.IntegerField(read_only=True)

    class Meta:
        model = Product
        fields = [
            'id', 'name', 'sku', 'barcode', 'category', 'category_name',
            'min_stock', 'is_archived', 'total_available', 'created_at', 'updated_at',
        ]


class ProductDetailSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    total_available = serializers.IntegerField(read_only=True)
    batches = BatchSerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = [
            'id', 'name', 'sku', 'barcode', 'category', 'category_name',
            'min_stock', 'is_archived', 'total_available',
            'batches', 'created_at', 'updated_at',
        ]


class ProductCreateUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ['id', 'name', 'sku', 'barcode', 'category', 'min_stock']

    def validate_barcode(self, value):
        if value and Product.objects.filter(barcode=value).exclude(
            pk=getattr(self.instance, 'pk', None)
        ).exists():
            raise serializers.ValidationError('Товар з таким штрих-кодом вже існує.')
        return value


class ReceiveStockSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)

    def validate_product_id(self, value):
        try:
            Product.objects.get(pk=value, is_archived=False)
        except Product.DoesNotExist:
            raise serializers.ValidationError('Товар не знайдено або архівовано.')
        return value


class WriteOffSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)
    reason = serializers.CharField()

    def validate_product_id(self, value):
        try:
            Product.objects.get(pk=value, is_archived=False)
        except Product.DoesNotExist:
            raise serializers.ValidationError('Товар не знайдено або архівовано.')
        return value


class BarcodeLookupSerializer(serializers.Serializer):
    barcode = serializers.CharField()


class StockMovementSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source='product.name', read_only=True)
    username = serializers.CharField(source='user.username', read_only=True, default=None)

    class Meta:
        model = StockMovement
        fields = [
            'id', 'product', 'product_name', 'batch', 'movement_type',
            'quantity', 'reason', 'user', 'username', 'order', 'created_at',
        ]
