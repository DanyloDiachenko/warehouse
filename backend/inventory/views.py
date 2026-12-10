from django.db.models import Sum
from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import AuditLog
from accounts.permissions import IsManager
from accounts.services import get_client_ip, log_action

from .models import Category, Product, StockMovement
from .serializers import (
    BarcodeLookupSerializer,
    CategorySerializer,
    ProductCreateUpdateSerializer,
    ProductDetailSerializer,
    ProductListSerializer,
    ReceiveStockSerializer,
    StockMovementSerializer,
    WriteOffSerializer,
)
from .services import InsufficientStockError, receive_stock, write_off_stock


class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [IsAuthenticated, IsManager]
    search_fields = ['name']


class ProductViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    search_fields = ['name', 'sku', 'barcode']
    filterset_fields = ['category', 'is_archived']
    ordering_fields = ['name', 'sku', 'created_at']

    def get_queryset(self):
        return (
            Product.objects
            .select_related('category')
            .annotate(total_available=Sum('batches__quantity_available'))
            .order_by('name')
        )

    def get_serializer_class(self):
        if self.action in ('create', 'update', 'partial_update'):
            return ProductCreateUpdateSerializer
        if self.action == 'retrieve':
            return ProductDetailSerializer
        return ProductListSerializer

    def get_permissions(self):
        if self.action in ('create', 'update', 'partial_update', 'destroy'):
            return [IsAuthenticated(), IsManager()]
        return [IsAuthenticated()]

    def perform_create(self, serializer):
        product = serializer.save()
        log_action(
            user=self.request.user,
            action=AuditLog.Action.PRODUCT_CREATED,
            entity_type='Product',
            entity_id=product.pk,
            details={'name': product.name, 'sku': product.sku},
            ip_address=get_client_ip(self.request),
        )

    def perform_update(self, serializer):
        product = serializer.save()
        log_action(
            user=self.request.user,
            action=AuditLog.Action.PRODUCT_UPDATED,
            entity_type='Product',
            entity_id=product.pk,
            details=serializer.validated_data,
            ip_address=get_client_ip(self.request),
        )

    def perform_destroy(self, instance):
        if instance.movements.exists():
            instance.is_archived = True
            instance.save(update_fields=['is_archived'])
            log_action(
                user=self.request.user,
                action=AuditLog.Action.PRODUCT_ARCHIVED,
                entity_type='Product',
                entity_id=instance.pk,
                ip_address=get_client_ip(self.request),
            )
        else:
            instance.delete()


class BarcodeLookupView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = BarcodeLookupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        barcode = serializer.validated_data['barcode']
        try:
            product = (
                Product.objects
                .select_related('category')
                .annotate(total_available=Sum('batches__quantity_available'))
                .get(barcode=barcode, is_archived=False)
            )
            return Response(ProductDetailSerializer(product).data)
        except Product.DoesNotExist:
            return Response(
                {'detail': 'Товар не знайдено.', 'barcode': barcode},
                status=status.HTTP_404_NOT_FOUND,
            )


class ReceiveStockView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ReceiveStockSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product = Product.objects.get(pk=serializer.validated_data['product_id'])
        quantity = serializer.validated_data['quantity']
        batch = receive_stock(product, quantity, request.user)
        log_action(
            user=request.user,
            action=AuditLog.Action.STOCK_RECEIVED,
            entity_type='Product',
            entity_id=product.pk,
            details={'quantity': quantity, 'batch_id': batch.pk},
            ip_address=get_client_ip(request),
        )
        return Response(
            {'detail': 'Товар успішно прийнято.', 'batch_id': batch.pk, 'quantity': quantity},
            status=status.HTTP_201_CREATED,
        )


class WriteOffView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def post(self, request):
        serializer = WriteOffSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product = Product.objects.get(pk=serializer.validated_data['product_id'])
        quantity = serializer.validated_data['quantity']
        reason = serializer.validated_data['reason']
        try:
            write_off_stock(product, quantity, reason, request.user)
        except InsufficientStockError as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        log_action(
            user=request.user,
            action=AuditLog.Action.STOCK_WRITE_OFF,
            entity_type='Product',
            entity_id=product.pk,
            details={'quantity': quantity, 'reason': reason},
            ip_address=get_client_ip(request),
        )
        return Response({'detail': 'Товар списано.'})


class StockMovementListView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request):
        qs = StockMovement.objects.select_related('product', 'user', 'batch').all()
        product_id = request.query_params.get('product')
        movement_type = request.query_params.get('type')
        date_from = request.query_params.get('from')
        date_to = request.query_params.get('to')
        if product_id:
            qs = qs.filter(product_id=product_id)
        if movement_type:
            qs = qs.filter(movement_type=movement_type)
        if date_from:
            qs = qs.filter(created_at__gte=date_from)
        if date_to:
            qs = qs.filter(created_at__lte=date_to)
        from rest_framework.pagination import PageNumberPagination
        paginator = PageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = StockMovementSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)
