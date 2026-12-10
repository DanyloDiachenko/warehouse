import { useCallback, useEffect, useState } from 'react';
import { extractErrorMessage } from '../api/client';
import { usersApi } from '../api/endpoints';
import type { AuditLog, User } from '../types';

const ACTION_OPTIONS = [
  { value: '', label: 'Усі дії' },
  { value: 'login', label: 'Вхід' },
  { value: 'login_failed', label: 'Невдала спроба входу' },
  { value: 'logout', label: 'Вихід' },
  { value: 'user_created', label: 'Створення користувача' },
  { value: 'user_updated', label: 'Оновлення користувача' },
  { value: 'user_blocked', label: 'Блокування користувача' },
  { value: 'user_unblocked', label: 'Розблокування користувача' },
  { value: 'password_reset', label: 'Скидання паролю' },
  { value: 'product_created', label: 'Створення товару' },
  { value: 'product_updated', label: 'Оновлення товару' },
  { value: 'product_archived', label: 'Архівування товару' },
  { value: 'stock_received', label: 'Приймання товару' },
  { value: 'stock_write_off', label: 'Списання товару' },
  { value: 'order_created', label: 'Створення замовлення' },
  { value: 'order_status_changed', label: 'Зміна статусу замовлення' },
  { value: 'order_shipped', label: 'Відвантаження' },
  { value: 'item_picked', label: 'Збір позиції' },
];

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [userFilter, setUserFilter] = useState('');
  const [action, setAction] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    usersApi
      .list(1)
      .then((res) => setUsers(res.data.results))
      .catch(() => {});
  }, []);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await usersApi.auditLog({
        page,
        user: userFilter || undefined,
        action: action || undefined,
        from: dateFrom || undefined,
        to: dateTo ? `${dateTo}T23:59:59` : undefined,
      });
      setLogs(res.data.results);
      setCount(res.data.count);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, userFilter, action, dateFrom, dateTo]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const actionLabel = (val: string) =>
    ACTION_OPTIONS.find((a) => a.value === val)?.label ?? val;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Журнал дій</h1>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            value={userFilter}
            onChange={(e) => {
              setPage(1);
              setUserFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">Усі користувачі</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.username}
              </option>
            ))}
          </select>
          <select
            value={action}
            onChange={(e) => {
              setPage(1);
              setAction(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPage(1);
              setDateFrom(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setPage(1);
              setDateTo(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">Час</th>
                <th className="px-4 py-3 font-semibold">Користувач</th>
                <th className="px-4 py-3 font-semibold">Дія</th>
                <th className="px-4 py-3 font-semibold">Обʼєкт</th>
                <th className="px-4 py-3 font-semibold">Деталі</th>
                <th className="px-4 py-3 font-semibold">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Завантаження...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Записів не знайдено
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                      {new Date(log.created_at).toLocaleString('uk-UA')}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {log.username ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-800">{actionLabel(log.action)}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {log.entity_type ? `${log.entity_type} #${log.entity_id ?? ''}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate">
                      {Object.keys(log.details || {}).length > 0
                        ? JSON.stringify(log.details)
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{log.ip_address ?? '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Всього записів: {count}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
            >
              Назад
            </button>
            <span className="px-2 py-1">Сторінка {page}</span>
            <button
              type="button"
              disabled={page * 25 >= count}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40"
            >
              Далі
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
