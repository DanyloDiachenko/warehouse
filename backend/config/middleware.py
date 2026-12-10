from django.conf import settings


class CSPMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if hasattr(settings, 'CSP_DEFAULT_SRC'):
            directives = []
            for attr in dir(settings):
                if attr.startswith('CSP_') and attr != 'CSP_REPORT_URI':
                    directive_name = attr[4:].lower().replace('_', '-')
                    values = getattr(settings, attr)
                    if values:
                        directives.append(f"{directive_name} {' '.join(values)}")
            if directives:
                response['Content-Security-Policy'] = '; '.join(directives)
        return response
