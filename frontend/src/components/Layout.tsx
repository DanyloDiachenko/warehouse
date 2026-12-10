import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ClipboardList,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  QrCode,
  ScrollText,
  Users,
  X,
} from 'lucide-react';
import { analyticsApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../hooks/useWebSocket';
import type { Alert } from '../types';
import { AlertTypeBadge } from './StatusBadge';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const isManager = user?.role === 'manager';

  const loadAlerts = useCallback(async () => {
    if (!user || !isManager) return;
    try {
      const res = await analyticsApi.listAlerts({ unread: 'true' });
      setAlerts(res.data.results);
      setUnreadCount(res.data.count);
    } catch {
      // Ignore alert polling errors
    }
  }, [user, isManager]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  useWebSocket('alerts', Boolean(user && isManager), () => {
    loadAlerts();
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const handleMarkRead = async (id: number) => {
    await analyticsApi.markAlertRead(id);
    loadAlerts();
  };

  const handleMarkAllRead = async () => {
    await analyticsApi.markAllAlertsRead();
    loadAlerts();
  };

  if (!isManager) {
    const storekeeperLinks = [
      { to: '/receiving', label: 'Приймання', icon: QrCode },
      { to: '/orders', label: 'Комплектація', icon: ClipboardList },
    ];

    return (
      <div className="min-h-screen flex flex-col bg-slate-50 pb-16">
        <header className="sticky top-0 z-30 flex items-center justify-between bg-[#152238] px-4 py-3 text-white shadow">
          <div>
            <div className="text-sm font-semibold leading-tight">WMS Склад</div>
            <div className="text-xs text-slate-300">
              Комірник: {user?.first_name ? `${user.first_name} ${user.last_name}`.trim() : user?.username}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
          >
            <LogOut className="h-4 w-4" />
            Вийти
          </button>
        </header>

        <main className="flex-1 mx-auto w-full max-w-md p-4">{children}</main>

        <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white">
          <div className="mx-auto grid max-w-md grid-cols-2">
            {storekeeperLinks.map(({ to, label, icon: Icon }) => {
              const active = location.pathname.startsWith(to);
              return (
                <Link
                  key={to}
                  to={to}
                  className={`flex flex-col items-center justify-center py-2.5 text-xs font-medium ${
                    active ? 'text-blue-700 bg-blue-50/70' : 'text-slate-600'
                  }`}
                >
                  <Icon className="h-5 w-5 mb-0.5" />
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  const managerLinks = [
    { to: '/dashboard', label: 'Дашборд', icon: LayoutDashboard },
    { to: '/products', label: 'Товари', icon: Package },
    { to: '/orders', label: 'Замовлення', icon: ClipboardList },
    { to: '/receiving', label: 'Приймання', icon: QrCode },
    { to: '/reports', label: 'Звіти', icon: FileBarChart2 },
    { to: '/users', label: 'Користувачі', icon: Users },
    { to: '/audit', label: 'Журнал дій', icon: ScrollText },
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#152238] text-slate-200">
      <div className="px-5 py-5 border-b border-slate-700/60">
        <div className="text-lg font-bold tracking-tight text-white">WMS Склад</div>
        <div className="text-xs text-slate-400 mt-0.5">Панель менеджера</div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4">
        {managerLinks.map(({ to, label, icon: Icon }) => {
          const active = location.pathname === to || location.pathname.startsWith(`${to}/`);
          return (
            <Link
              key={to}
              to={to}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-slate-700/80 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-700/60 p-4">
        <div className="text-sm font-medium text-white truncate">
          {user?.first_name ? `${user.first_name} ${user.last_name}`.trim() : user?.username}
        </div>
        <div className="text-xs text-slate-400 mb-3">Менеджер</div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          <LogOut className="h-4 w-4" />
          Вийти
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-100">
      <aside className="hidden lg:block w-60 shrink-0">{SidebarContent}</aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64">{SidebarContent}</div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6 py-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="hidden lg:block text-sm text-slate-500">
            Веб-застосунок підтримки роботи складу
          </div>

          <div className="relative flex items-center gap-3 ml-auto">
            <button
              type="button"
              onClick={() => setAlertsOpen((v) => !v)}
              className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              title="Сповіщення про залишки"
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {alertsOpen && (
              <div className="absolute right-0 top-12 z-40 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <span className="text-sm font-semibold text-slate-800">
                    Сповіщення ({unreadCount})
                  </span>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-medium text-blue-700 hover:underline"
                      >
                        Прочитати всі
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAlertsOpen(false)}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {alerts.length === 0 ? (
                    <div className="p-4 text-center text-sm text-slate-500">
                      Непрочитаних сповіщень немає
                    </div>
                  ) : (
                    alerts.map((alert) => (
                      <div key={alert.id} className="flex items-start justify-between gap-2 p-3">
                        <div className="space-y-1">
                          <div className="text-sm font-medium text-slate-800">
                            {alert.product_name}
                          </div>
                          <div className="text-xs text-slate-500">SKU: {alert.product_sku}</div>
                          <AlertTypeBadge type={alert.alert_type} />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleMarkRead(alert.id)}
                          className="shrink-0 rounded border border-slate-200 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50"
                        >
                          ОК
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
