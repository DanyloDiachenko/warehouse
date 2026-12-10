from celery import shared_task

from .services import check_low_stock


@shared_task
def check_low_stock_task():
    return check_low_stock()
