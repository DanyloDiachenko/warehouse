from django.urls import path

from .views import (
    AlertListView,
    AlertMarkAllReadView,
    AlertMarkReadView,
    CheckLowStockView,
    DashboardView,
    MovementsReportExcelView,
    MovementsReportPDFView,
    StockReportExcelView,
    StockReportPDFView,
)

urlpatterns = [
    path('dashboard/', DashboardView.as_view(), name='dashboard'),
    path('alerts/', AlertListView.as_view(), name='alert_list'),
    path('alerts/<int:pk>/read/', AlertMarkReadView.as_view(), name='alert_mark_read'),
    path('alerts/read-all/', AlertMarkAllReadView.as_view(), name='alert_mark_all_read'),
    path('alerts/check/', CheckLowStockView.as_view(), name='check_low_stock'),
    path('reports/stock/excel/', StockReportExcelView.as_view(), name='stock_report_excel'),
    path('reports/stock/pdf/', StockReportPDFView.as_view(), name='stock_report_pdf'),
    path('reports/movements/excel/', MovementsReportExcelView.as_view(), name='movements_report_excel'),
    path('reports/movements/pdf/', MovementsReportPDFView.as_view(), name='movements_report_pdf'),
]
