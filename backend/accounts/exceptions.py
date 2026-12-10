from rest_framework.exceptions import PermissionDenied
from rest_framework.views import exception_handler

from .services import get_client_ip, log_action


def custom_exception_handler(exc, context):
    """Log HTTP 403 PermissionDenied attempts to AuditLog as required by 4.2.1."""
    response = exception_handler(exc, context)
    if response is not None and response.status_code == 403:
        request = context.get('request')
        user = getattr(request, 'user', None)
        if user is not None and user.is_authenticated:
            log_action(
                user=user,
                action='forbidden_access',
                entity_type='endpoint',
                details={
                    'path': request.path,
                    'method': request.method,
                    'detail': str(exc) if isinstance(exc, PermissionDenied) else 'Forbidden',
                },
                ip_address=get_client_ip(request),
            )
    return response
