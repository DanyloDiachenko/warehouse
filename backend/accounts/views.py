from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from drf_spectacular.utils import extend_schema, extend_schema_view, OpenApiParameter
from rest_framework import generics, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .models import AuditLog
from .permissions import IsManager
from .serializers import (
    AuditLogSerializer,
    CustomTokenObtainPairSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    SetPasswordSerializer,
    UserCreateSerializer,
    UserSerializer,
    UserUpdateSerializer,
)
from .services import get_client_ip, log_action

User = get_user_model()


@extend_schema(tags=['Auth'], summary='Вхід (JWT)', description='Повертає access + refresh токени. Throttle: 5/хв.')
class LoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'login'

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == 200:
            username = request.data.get('username')
            try:
                user = User.objects.get(username=username)
                log_action(
                    user=user,
                    action=AuditLog.Action.LOGIN,
                    ip_address=get_client_ip(request),
                )
            except User.DoesNotExist:
                pass
        return response


@extend_schema(
    tags=['Auth'], summary='Вихід', description='Додає refresh токен у чорний список.',
    request={'application/json': {'type': 'object', 'properties': {'refresh': {'type': 'string'}}}},
    responses={205: None},
)
class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            refresh_token = request.data.get('refresh')
            if refresh_token:
                token = RefreshToken(refresh_token)
                token.blacklist()
            log_action(
                user=request.user,
                action=AuditLog.Action.LOGOUT,
                ip_address=get_client_ip(request),
            )
            return Response(status=status.HTTP_205_RESET_CONTENT)
        except Exception:
            return Response(status=status.HTTP_400_BAD_REQUEST)


@extend_schema(tags=['Auth'], summary='Запит скидання пароля', description='Надсилає email з посиланням для скидання.')
class PasswordResetRequestView(generics.GenericAPIView):
    serializer_class = PasswordResetRequestSerializer
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']
        try:
            user = User.objects.get(email=email)
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            reset_link = f'{settings.FRONTEND_URL}/reset-password/{uid}/{token}'
            send_mail(
                subject='Відновлення пароля — WMS Склад',
                message=(
                    f'Вітаємо, {user.first_name or user.username}!\n\n'
                    f'Для відновлення пароля перейдіть за посиланням:\n{reset_link}\n\n'
                    f'Посилання дійсне протягом обмеженого часу.\n'
                    f'Якщо ви не запитували скидання пароля, проігноруйте цей лист.'
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=False,
            )
        except User.DoesNotExist:
            pass
        return Response({'detail': 'Якщо обліковий запис існує, інструкції надіслано на email.'})


@extend_schema(tags=['Auth'], summary='Підтвердження скидання пароля', description='Встановлює новий пароль за uid + token.')
class PasswordResetConfirmView(generics.GenericAPIView):
    serializer_class = PasswordResetConfirmSerializer
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            uid = force_str(urlsafe_base64_decode(serializer.validated_data['uid']))
            user = User.objects.get(pk=uid)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return Response(
                {'detail': 'Невалідне посилання.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not default_token_generator.check_token(user, serializer.validated_data['token']):
            return Response(
                {'detail': 'Токен прострочений або невалідний.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.set_password(serializer.validated_data['new_password'])
        user.save()
        log_action(
            user=user,
            action=AuditLog.Action.PASSWORD_RESET,
            entity_type='User',
            entity_id=user.pk,
            ip_address=get_client_ip(request),
        )
        return Response({'detail': 'Пароль успішно змінено.'})


@extend_schema(tags=['Auth'], summary='Поточний користувач', description='Повертає профіль авторизованого користувача.', responses=UserSerializer)
class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)


@extend_schema_view(
    list=extend_schema(tags=['Users'], summary='Список користувачів'),
    create=extend_schema(tags=['Users'], summary='Створити користувача'),
    retrieve=extend_schema(tags=['Users'], summary='Деталі користувача'),
    update=extend_schema(tags=['Users'], summary='Оновити користувача'),
    partial_update=extend_schema(tags=['Users'], summary='Часткове оновлення'),
    destroy=extend_schema(tags=['Users'], summary='Видалення (заборонено)'),
    reset_password=extend_schema(tags=['Users'], summary='Скинути пароль користувача'),
)
class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by('-date_joined')
    permission_classes = [IsAuthenticated, IsManager]
    search_fields = ['username', 'first_name', 'last_name', 'email']
    filterset_fields = ['role', 'is_active']

    def get_serializer_class(self):
        if self.action == 'create':
            return UserCreateSerializer
        if self.action in ('update', 'partial_update'):
            return UserUpdateSerializer
        return UserSerializer

    def perform_create(self, serializer):
        user = serializer.save()
        log_action(
            user=self.request.user,
            action=AuditLog.Action.USER_CREATED,
            entity_type='User',
            entity_id=user.pk,
            details={'username': user.username, 'role': user.role},
            ip_address=get_client_ip(self.request),
        )

    def perform_update(self, serializer):
        old_active = serializer.instance.is_active
        user = serializer.save()

        if old_active and not user.is_active:
            action_type = AuditLog.Action.USER_BLOCKED
        elif not old_active and user.is_active:
            action_type = AuditLog.Action.USER_UNBLOCKED
        else:
            action_type = AuditLog.Action.USER_UPDATED

        log_action(
            user=self.request.user,
            action=action_type,
            entity_type='User',
            entity_id=user.pk,
            details={'changes': serializer.validated_data},
            ip_address=get_client_ip(self.request),
        )

    def destroy(self, request, *args, **kwargs):
        return Response(
            {'detail': 'Видалення користувачів заборонено. Використовуйте блокування.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    @action(detail=True, methods=['post'], url_path='reset-password')
    def reset_password(self, request, pk=None):
        user = self.get_object()
        serializer = SetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user.set_password(serializer.validated_data['new_password'])
        user.save()
        log_action(
            user=request.user,
            action=AuditLog.Action.PASSWORD_RESET,
            entity_type='User',
            entity_id=user.pk,
            ip_address=get_client_ip(request),
        )
        return Response({'detail': 'Пароль скинуто.'})


@extend_schema(
    tags=['Audit'],
    summary='Журнал аудиту',
    description='Фільтрація: ?user=&action=&from=&to=',
    parameters=[
        OpenApiParameter('user', int, description='ID користувача'),
        OpenApiParameter('action', str, description='Тип дії'),
        OpenApiParameter('from', str, description='Дата від (ISO 8601)'),
        OpenApiParameter('to', str, description='Дата до (ISO 8601)'),
    ],
)
class AuditLogListView(generics.ListAPIView):
    serializer_class = AuditLogSerializer
    permission_classes = [IsAuthenticated, IsManager]

    def get_queryset(self):
        qs = AuditLog.objects.select_related('user').all()
        user_id = self.request.query_params.get('user')
        action = self.request.query_params.get('action')
        date_from = self.request.query_params.get('from')
        date_to = self.request.query_params.get('to')
        if user_id:
            qs = qs.filter(user_id=user_id)
        if action:
            qs = qs.filter(action=action)
        if date_from:
            qs = qs.filter(created_at__gte=date_from)
        if date_to:
            qs = qs.filter(created_at__lte=date_to)
        return qs
