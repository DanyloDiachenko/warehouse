from django.http import HttpResponse
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsManager

from .models import Alert
from .serializers import AlertSerializer
from .services import (
    check_low_stock,
    generate_movements_report_excel,
    generate_stock_report_excel,
    generate_stock_report_pdf,
    get_dashboard_stats,
)


class DashboardView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request):
        return Response(get_dashboard_stats())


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

    def post(self, request):
        count = Alert.objects.filter(is_read=False).update(is_read=True)
        return Response({'detail': f'Позначено {count} сповіщень.'})


class CheckLowStockView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def post(self, request):
        created = check_low_stock()
        return Response({'detail': f'Створено {created} нових сповіщень.'})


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


class StockReportPDFView(APIView):
    permission_classes = [IsAuthenticated, IsManager]

    def get(self, request):
        buf = generate_stock_report_pdf()
        response = HttpResponse(buf.getvalue(), content_type='application/pdf')
        response['Content-Disposition'] = 'attachment; filename="stock_report.pdf"'
        return response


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
