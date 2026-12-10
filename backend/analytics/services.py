import io
from datetime import timedelta

from django.db.models import Count, F, Sum
from django.utils import timezone

from analytics.models import Alert
from config.broadcast import broadcast_alert
from inventory.models import Batch, Product, StockMovement
from orders.models import Order


def get_dashboard_stats():
    now = timezone.now()
    month_ago = now - timedelta(days=30)

    products_total = Product.objects.filter(is_archived=False).count()
    orders_total = Order.objects.count()
    orders_month = Order.objects.filter(created_at__gte=month_ago).count()
    orders_by_status = dict(
        Order.objects.values_list('status').annotate(c=Count('id')).values_list('status', 'c')
    )

    movements_month = (
        StockMovement.objects
        .filter(created_at__gte=month_ago)
        .values('movement_type')
        .annotate(total_qty=Sum('quantity'))
    )
    movements_summary = {m['movement_type']: m['total_qty'] for m in movements_month}

    low_stock = list(
        Product.objects
        .filter(is_archived=False, min_stock__gt=0)
        .annotate(available=Sum('batches__quantity_available'))
        .filter(available__lt=F('min_stock'))
        .values('id', 'name', 'sku', 'min_stock', 'available')[:20]
    )
    out_of_stock = list(
        Product.objects
        .filter(is_archived=False)
        .annotate(available=Sum('batches__quantity_available'))
        .filter(available__lte=0)
        .values('id', 'name', 'sku')[:20]
    )

    unread_alerts = Alert.objects.filter(is_read=False).count()

    return {
        'products_total': products_total,
        'orders_total': orders_total,
        'orders_this_month': orders_month,
        'orders_by_status': orders_by_status,
        'movements_this_month': movements_summary,
        'low_stock_products': low_stock,
        'out_of_stock_products': out_of_stock,
        'unread_alerts': unread_alerts,
    }


def check_low_stock():
    """Create alerts for products below min_stock. Idempotent per product."""
    products = (
        Product.objects
        .filter(is_archived=False, min_stock__gt=0)
        .annotate(available=Sum('batches__quantity_available'))
    )
    created = 0
    for p in products:
        avail = p.available or 0
        if avail <= 0:
            alert_type = Alert.AlertType.OUT_OF_STOCK
        elif avail < p.min_stock:
            alert_type = Alert.AlertType.LOW_STOCK
        else:
            continue
        exists = Alert.objects.filter(
            product=p, alert_type=alert_type, is_read=False,
        ).exists()
        if not exists:
            Alert.objects.create(product=p, alert_type=alert_type)
            broadcast_alert(alert_type, p.pk, {
                'product_name': p.name, 'available': avail, 'min_stock': p.min_stock,
            })
            created += 1
    return created


def generate_stock_report_excel():
    """Generate Excel report of current stock levels."""
    from openpyxl import Workbook
    from openpyxl.styles import Font

    wb = Workbook()
    ws = wb.active
    ws.title = 'Залишки на складі'

    headers = ['Товар', 'SKU', 'Штрих-код', 'Категорія', 'Мін. залишок', 'Доступно']
    for col, h in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=h)
        cell.font = Font(bold=True)

    products = (
        Product.objects
        .filter(is_archived=False)
        .select_related('category')
        .annotate(available=Sum('batches__quantity_available'))
        .order_by('name')
    )
    for row, p in enumerate(products, 2):
        ws.cell(row=row, column=1, value=p.name)
        ws.cell(row=row, column=2, value=p.sku)
        ws.cell(row=row, column=3, value=p.barcode or '')
        ws.cell(row=row, column=4, value=p.category.name)
        ws.cell(row=row, column=5, value=p.min_stock)
        ws.cell(row=row, column=6, value=p.available or 0)

    for col in range(1, 7):
        ws.column_dimensions[chr(64 + col)].width = 20

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def generate_stock_report_pdf():
    """Generate PDF report of current stock levels."""
    from weasyprint import HTML

    products = (
        Product.objects
        .filter(is_archived=False)
        .select_related('category')
        .annotate(available=Sum('batches__quantity_available'))
        .order_by('name')
    )

    rows = ''
    for p in products:
        rows += f'''<tr>
            <td>{p.name}</td><td>{p.sku}</td><td>{p.barcode or "—"}</td>
            <td>{p.category.name}</td><td>{p.min_stock}</td><td>{p.available or 0}</td>
        </tr>'''

    now = timezone.now().strftime('%Y-%m-%d %H:%M')
    html_content = f'''<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
    body {{ font-family: sans-serif; font-size: 12px; }}
    h1 {{ font-size: 18px; }}
    table {{ border-collapse: collapse; width: 100%; }}
    th, td {{ border: 1px solid #ccc; padding: 6px 8px; text-align: left; }}
    th {{ background: #f0f0f0; font-weight: bold; }}
</style></head><body>
<h1>Звіт: Залишки на складі</h1>
<p>Дата: {now}</p>
<table>
<tr><th>Товар</th><th>SKU</th><th>Штрих-код</th><th>Категорія</th><th>Мін.</th><th>Доступно</th></tr>
{rows}
</table></body></html>'''

    buf = io.BytesIO()
    HTML(string=html_content).write_pdf(buf)
    buf.seek(0)
    return buf


def generate_movements_report_excel(date_from=None, date_to=None):
    """Generate Excel report of stock movements."""
    from openpyxl import Workbook
    from openpyxl.styles import Font

    wb = Workbook()
    ws = wb.active
    ws.title = 'Рух товарів'

    headers = ['Дата', 'Товар', 'SKU', 'Тип', 'Кількість', 'Користувач', 'Причина']
    for col, h in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=h)
        cell.font = Font(bold=True)

    qs = StockMovement.objects.select_related('product', 'user').order_by('-created_at')
    if date_from:
        qs = qs.filter(created_at__gte=date_from)
    if date_to:
        qs = qs.filter(created_at__lte=date_to)

    for row, m in enumerate(qs[:5000], 2):
        ws.cell(row=row, column=1, value=m.created_at.strftime('%Y-%m-%d %H:%M'))
        ws.cell(row=row, column=2, value=m.product.name)
        ws.cell(row=row, column=3, value=m.product.sku)
        ws.cell(row=row, column=4, value=m.get_movement_type_display())
        ws.cell(row=row, column=5, value=m.quantity)
        ws.cell(row=row, column=6, value=m.user.username if m.user else '')
        ws.cell(row=row, column=7, value=m.reason)

    for col in range(1, 8):
        ws.column_dimensions[chr(64 + col)].width = 18

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return buf


def generate_movements_report_pdf(date_from=None, date_to=None):
    """Generate PDF report of stock movements."""
    from django.utils.html import escape
    from weasyprint import HTML

    qs = StockMovement.objects.select_related('product', 'user').order_by('-created_at')
    if date_from:
        qs = qs.filter(created_at__gte=date_from)
    if date_to:
        qs = qs.filter(created_at__lte=date_to)

    rows = ''
    for m in qs[:2000]:
        rows += (
            f'<tr>'
            f'<td>{m.created_at.strftime("%Y-%m-%d %H:%M")}</td>'
            f'<td>{escape(m.product.name)}</td>'
            f'<td>{escape(m.product.sku)}</td>'
            f'<td>{escape(m.get_movement_type_display())}</td>'
            f'<td>{m.quantity}</td>'
            f'<td>{escape(m.user.username) if m.user else "—"}</td>'
            f'<td>{escape(m.reason or "—")}</td>'
            f'</tr>'
        )

    now = timezone.now().strftime('%Y-%m-%d %H:%M')
    period = f'{date_from or "початок"} — {date_to or "зараз"}'
    html_content = f'''<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
    body {{ font-family: sans-serif; font-size: 11px; }}
    h1 {{ font-size: 17px; }}
    table {{ border-collapse: collapse; width: 100%; }}
    th, td {{ border: 1px solid #ccc; padding: 5px 7px; text-align: left; }}
    th {{ background: #f0f0f0; font-weight: bold; }}
</style></head><body>
<h1>Звіт: Рух товарів</h1>
<p>Період: {escape(period)} | Сформовано: {now}</p>
<table>
<tr><th>Дата</th><th>Товар</th><th>SKU</th><th>Тип</th><th>Кількість</th><th>Користувач</th><th>Причина</th></tr>
{rows}
</table></body></html>'''

    buf = io.BytesIO()
    HTML(string=html_content).write_pdf(buf)
    buf.seek(0)
    return buf
