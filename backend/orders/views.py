from django.db.models import Count, Q
from drf_spectacular.utils import extend_schema, inline_serializer, OpenApiParameter
from rest_framework import serializers as s, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsManager

from .models import Order, OrderItem
from .serializers import (
    OrderAssignSerializer,
    OrderCreateSerializer,
    OrderDetailSerializer,
    OrderListSerializer,
    PickItemSerializer,
)
from .services import (
    ReservationError,
    assign_order,
    cancel_order,
    create_order,
    pick_item,
    ship_order,
)


@extend_schema(tags=['Orders'])
class OrderListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary='Список замовлень',
        parameters=[
            OpenApiParameter('status', str, description='Фільтр за статусом'),
            OpenApiParameter('assigned_to', str, description='ID комірника, me або unassigned'),
        ],
        responses=OrderListSerializer(many=True),
    )
    def get(self, request):
        qs = (
            Order.objects
            .select_related('created_by', 'assigned_to')
            .annotate(items_count=Count('items'))
        )
        status_filter = request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)

        assigned_filter = request.query_params.get('assigned_to')
        if assigned_filter == 'me':
            qs = qs.filter(assigned_to=request.user)
        elif assigned_filter == 'unassigned':
            qs = qs.filter(assigned_to__isnull=True)
        elif assigned_filter:
            qs = qs.filter(assigned_to_id=assigned_filter)
        elif request.user.is_storekeeper:
            qs = qs.filter(Q(assigned_to=request.user) | Q(assigned_to__isnull=True))

        from rest_framework.pagination import PageNumberPagination
        paginator = PageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            OrderListSerializer(page, many=True).data,
        )

    @extend_schema(summary='Створити замовлення (FIFO-резервування)', description='Автоматично резервує товар з найстаріших партій.', request=OrderCreateSerializer, responses=OrderDetailSerializer)
    def post(self, request):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = create_order(
            serializer.validated_data['items'],
            request.user,
            request,
            assigned_to_id=serializer.validated_data.get('assigned_to'),
        )
        return Response(
            OrderDetailSerializer(order).data,
            status=status.HTTP_201_CREATED,
        )


@extend_schema(tags=['Orders'], summary='Деталі замовлення', responses=OrderDetailSerializer)
class OrderDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        try:
            order = (
                Order.objects
                .select_related('created_by', 'assigned_to')
                .prefetch_related('items__product', 'items__reservations__batch')
                .get(pk=pk)
            )
        except Order.DoesNotExist:
            return Response({'detail': 'Замовлення не знайдено.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(OrderDetailSerializer(order).data)


_detail = inline_serializer('OrderDetailResponse', fields={'detail': s.CharField()})

class OrderShipView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    @extend_schema(tags=['Orders'], summary='Відвантажити замовлення (менеджер)', description='Конвертує резервування в shipment. Потрібен статус "ready".', request=None, responses=_detail)
    def post(self, request, pk):
        try:
            order = Order.objects.get(pk=pk)
        except Order.DoesNotExist:
            return Response({'detail': 'Замовлення не знайдено.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            ship_order(order, request.user, request)
        except ReservationError as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'detail': 'Замовлення відвантажено.', 'number': order.number})


class OrderCancelView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    @extend_schema(tags=['Orders'], summary='Скасувати замовлення (менеджер)', description='Повертає зарезервований товар назад у партії.', request=None, responses=_detail)
    def post(self, request, pk):
        try:
            order = Order.objects.get(pk=pk)
        except Order.DoesNotExist:
            return Response({'detail': 'Замовлення не знайдено.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            cancel_order(order, request.user, request)
        except ReservationError as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'detail': 'Замовлення скасовано.', 'number': order.number})


@extend_schema(tags=['Orders'], summary='Зібрати позицію замовлення', description='Комплектація. Коли всі позиції зібрано — статус "ready".', request=PickItemSerializer, responses=_detail)
class PickItemView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        serializer = PickItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            order = Order.objects.get(pk=pk)
        except Order.DoesNotExist:
            return Response({'detail': 'Замовлення не знайдено.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            oi = OrderItem.objects.get(
                pk=serializer.validated_data['order_item_id'],
                order=order,
            )
        except OrderItem.DoesNotExist:
            return Response({'detail': 'Позицію не знайдено.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            pick_item(oi, serializer.validated_data['quantity'], request.user, request)
        except ReservationError as e:
            return Response({'detail': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({'detail': 'Товар зібрано.'})


class OrderAssignView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    @extend_schema(
        tags=['Orders'],
        summary='Призначити комірника на замовлення (менеджер)',
        request=OrderAssignSerializer,
        responses=OrderDetailSerializer,
    )
    def post(self, request, pk):
        serializer = OrderAssignSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            order = Order.objects.get(pk=pk)
        except Order.DoesNotExist:
            return Response({'detail': 'Замовлення не знайдено.'}, status=status.HTTP_404_NOT_FOUND)
        order = assign_order(
            order,
            serializer.validated_data['assigned_to'],
            request.user,
            request,
        )
        return Response(OrderDetailSerializer(order).data)
