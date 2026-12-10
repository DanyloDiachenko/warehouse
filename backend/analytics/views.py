from django.http import HttpResponse
from drf_spectacular.utils import extend_schema, inline_serializer, OpenApiParameter
from rest_framework import serializers as s, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsManager

_detail = inline_serializer('DetailResponse', fields={'detail': s.CharField()})
_dashboard = inline_serializer('DashboardResponse', fields={
    'products_total': s.IntegerField(),
    'orders_total': s.IntegerField(),
    'orders_by_status': s.DictField(),
    'movements_summary': s.DictField(),
    'low_stock_products': s.ListField(),
    'out_of_stock_products': s.ListField(),
    'unread_alerts': s.IntegerField(),
})

from .models import Alert
from .serializers import AlertSerializer
from .services import (
    check_low_stock,
    generate_movements_report_excel,
    generate_movements_report_pdf,
    generate_stock_report_excel,
    generate_stock_report_pdf,
    get_dashboard_stats,
)


@extend_schema(tags=['Analytics'], summary='Дашборд', description='Агреговані метрики: кількість товарів, замовлень, рух, low-stock.', responses=_dashboard)
class DashboardView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request):
        return Response(get_dashboard_stats())


@extend_schema(
    tags=['Analytics'],
    summary='Список сповіщень',
    parameters=[OpenApiParameter('unread', str, description='true — тільки непрочитані')],
    responses=AlertSerializer(many=True),
)
class AlertListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = Alert.objects.select_related('product').all()
        unread_only = request.query_params.get('unread')
        if unread_only == 'true':
            qs = qs.filter(is_read=False)
        from rest_framework.pagination import PageNumberPagination
        paginator = PageNumberPagination()
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(AlertSerializer(page, many=True).data)


class AlertMarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Analytics'], summary='Позначити сповіщення прочитаним', request=None, responses=_detail)
    def post(self, request, pk):
        try:
            alert = Alert.objects.get(pk=pk)
        except Alert.DoesNotExist:
            return Response({'detail': 'Сповіщення не знайдено.'}, status=status.HTTP_404_NOT_FOUND)
        alert.is_read = True
        alert.save(update_fields=['is_read'])
        return Response({'detail': 'Прочитано.'})


class AlertMarkAllReadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(tags=['Analytics'], summary='Позначити всі сповіщення прочитаними', request=None, responses=_detail)
    def post(self, request):
        count = Alert.objects.filter(is_read=False).update(is_read=True)
        return Response({'detail': f'Позначено {count} сповіщень.'})


class CheckLowStockView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    @extend_schema(tags=['Analytics'], summary='Перевірити low-stock (менеджер)', description='Створює сповіщення для товарів з кількістю нижче min_stock.', request=None, responses=_detail)
    def post(self, request):
        created = check_low_stock()
        return Response({'detail': f'Створено {created} нових сповіщень.'})


@extend_schema(tags=['Analytics'], summary='Звіт по залишках (Excel)', responses={(200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): bytes})
class StockReportExcelView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request):
        buf = generate_stock_report_excel()
        response = HttpResponse(
            buf.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        response['Content-Disposition'] = 'attachment; filename="stock_report.xlsx"'
        return response


@extend_schema(tags=['Analytics'], summary='Звіт по залишках (PDF)', responses={(200, 'application/pdf'): bytes})
class StockReportPDFView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request):
        buf = generate_stock_report_pdf()
        response = HttpResponse(buf.getvalue(), content_type='application/pdf')
        response['Content-Disposition'] = 'attachment; filename="stock_report.pdf"'
        return response


@extend_schema(
    tags=['Analytics'],
    summary='Звіт руху товарів (Excel)',
    parameters=[
        OpenApiParameter('from', str, description='Дата від (ISO 8601)'),
        OpenApiParameter('to', str, description='Дата до (ISO 8601)'),
    ],
    responses={(200, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'): bytes},
)
class MovementsReportExcelView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request):
        date_from = request.query_params.get('from')
        date_to = request.query_params.get('to')
        buf = generate_movements_report_excel(date_from, date_to)
        response = HttpResponse(
            buf.getvalue(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        response['Content-Disposition'] = 'attachment; filename="movements_report.xlsx"'
        return response


@extend_schema(
    tags=['Analytics'],
    summary='Звіт руху товарів (PDF)',
    parameters=[
        OpenApiParameter('from', str, description='Дата від (ISO 8601)'),
        OpenApiParameter('to', str, description='Дата до (ISO 8601)'),
    ],
    responses={(200, 'application/pdf'): bytes},
)
class MovementsReportPDFView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request):
        date_from = request.query_params.get('from')
        date_to = request.query_params.get('to')
        buf = generate_movements_report_pdf(date_from, date_to)
        response = HttpResponse(buf.getvalue(), content_type='application/pdf')
        response['Content-Disposition'] = 'attachment; filename="movements_report.pdf"'
        return response
