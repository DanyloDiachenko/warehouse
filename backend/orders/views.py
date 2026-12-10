from django.db.models import Count
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsManager

from .models import Order, OrderItem
from .serializers import (
    OrderCreateSerializer,
    OrderDetailSerializer,
    OrderListSerializer,
    PickItemSerializer,
)
from .services import (
    ReservationError,
    cancel_order,
    create_order,
    pick_item,
    ship_order,
)


class OrderListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = (
            Order.objects
            .select_related('created_by', 'assigned_to')
            .annotate(items_count=Count('items'))
        )
        status_filter = request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)
        from rest_framework.pagination import PageNumberPagination
        paginator = PageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(
            OrderListSerializer(page, many=True).data,
        )

    def post(self, request):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = create_order(
            serializer.validated_data['items'],
            request.user,
            request,
        )
        return Response(
            OrderDetailSerializer(order).data,
            status=status.HTTP_201_CREATED,
        )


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


class OrderShipView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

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
