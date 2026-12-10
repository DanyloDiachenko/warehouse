import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, BellRing, CheckCheck, FileSpreadsheet, FileText } from 'lucide-react';
import { extractErrorMessage } from '../api/client';
import { analyticsApi, inventoryApi } from '../api/endpoints';
import { AlertTypeBadge, MovementTypeBadge } from '../components/StatusBadge';
import type { Alert, Product, StockMovement } from '../types';

interface CategoryReportRow {
  category: string;
  receipt: number;
  outgoing: number;
  writeOff: number;
}

export function ReportsPage() {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [reportGenerated, setReportGenerated] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [categoryRows, setCategoryRows] = useState<CategoryReportRow[]>([]);
  const [periodMovements, setPeriodMovements] = useState<StockMovement[]>([]);

  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loadingAlerts, setLoadingAlerts] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setLoadingAlerts(true);
    try {
      const res = await analyticsApi.listAlerts();
      setAlerts(res.data.results);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoadingAlerts(false);
    }
  }, []);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleGenerateReport = async () => {
    setError(null);
    setGenerating(true);
    try {
      const fromParam = dateFrom || undefined;
      const toParam = dateTo ? `${dateTo}T23:59:59` : undefined;

      const [prodRes, firstMovRes] = await Promise.all([
        inventoryApi.listProducts({ page: 1 }),
        inventoryApi.listMovements({ from: fromParam, to: toParam, page: 1 }),
      ]);

      const products: Product[] = [...prodRes.data.results];
      let prodPage = prodRes.data.next ? 2 : 0;
      while (prodPage > 0 && prodPage <= 10) {
        const nextProd = await inventoryApi.listProducts({ page: prodPage });
        products.push(...nextProd.data.results);
        prodPage = nextProd.data.next ? prodPage + 1 : 0;
      }

      const productCategoryMap = new Map<number, string>();
      products.forEach((p) => productCategoryMap.set(p.id, p.category_name || 'Інше'));

      const movements: StockMovement[] = [...firstMovRes.data.results];
      let movPage = firstMovRes.data.next ? 2 : 0;
      while (movPage > 0 && movPage <= 10) {
        const nextMov = await inventoryApi.listMovements({
          from: fromParam,
          to: toParam,
          page: movPage,
        });
        movements.push(...nextMov.data.results);
        movPage = nextMov.data.next ? movPage + 1 : 0;
      }

      const grouped: Record<string, CategoryReportRow> = {};
      movements.forEach((m) => {
        const cat = productCategoryMap.get(m.product) ?? 'Інше';
        if (!grouped[cat]) {
          grouped[cat] = { category: cat, receipt: 0, outgoing: 0, writeOff: 0 };
        }
        if (m.movement_type === 'receipt') {
          grouped[cat].receipt += m.quantity;
        } else if (m.movement_type === 'shipment') {
          grouped[cat].outgoing += m.quantity;
        } else if (m.movement_type === 'write_off') {
          grouped[cat].writeOff += m.quantity;
        }
      });

      setCategoryRows(Object.values(grouped));
      setPeriodMovements(movements);
      setReportGenerated(true);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const handleCheckLowStock = async () => {
    setError(null);
    setMessage(null);
    try {
      const res = await analyticsApi.checkLowStock();
      setMessage(res.data.detail);
      await loadAlerts();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleMarkAllRead = async () => {
    setError(null);
    try {
      const res = await analyticsApi.markAllAlertsRead();
      setMessage(res.data.detail);
      await loadAlerts();
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleDownloadMovements = () => {
    analyticsApi.downloadMovementsExcel({
      from: dateFrom || undefined,
      to: dateTo ? `${dateTo}T23:59:59` : undefined,
    });
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Звіти та сповіщення</h1>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-800">Звіт по залишках на складі</h2>
          <p className="text-xs text-slate-500">
            Актуальні залишки по всіх активних товарах з індикацією мінімального порогу.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => analyticsApi.downloadStockPdf()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1d4b8f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173d75]"
            >
              <FileText className="h-4 w-4" />
              Завантажити PDF
            </button>
            <button
              type="button"
              onClick={() => analyticsApi.downloadStockExcel()}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-600 bg-white px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Завантажити Excel
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-bold text-slate-800">Аналітика руху товарів за період</h2>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Від</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">До</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateReport}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1d4b8f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173d75] disabled:opacity-50"
            >
              <BarChart3 className="h-4 w-4" />
              {generating ? 'Формування...' : 'Згенерувати звіт'}
            </button>
            <button
              type="button"
              onClick={handleDownloadMovements}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-600 bg-white px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Експорт у Excel
            </button>
          </div>
        </div>
      </div>

      {reportGenerated && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
          <h2 className="text-base font-bold text-slate-800">
            Згрупована аналітика за категоріями ({periodMovements.length} операцій)
          </h2>

          {categoryRows.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              За обраний період операцій не знайдено.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryRows}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="receipt" name="Прихід" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="outgoing" name="Відвантаження" fill="#1d4b8f" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="writeOff" name="Списання" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="px-3 py-2 font-semibold">Категорія</th>
                      <th className="px-3 py-2 font-semibold">Прихід</th>
                      <th className="px-3 py-2 font-semibold">Відвантаження</th>
                      <th className="px-3 py-2 font-semibold">Списання</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {categoryRows.map((row) => (
                      <tr key={row.category}>
                        <td className="px-3 py-2 font-medium">{row.category}</td>
                        <td className="px-3 py-2 text-emerald-700 font-semibold">+{row.receipt}</td>
                        <td className="px-3 py-2 text-blue-700 font-semibold">{row.outgoing}</td>
                        <td className="px-3 py-2 text-rose-600 font-semibold">{row.writeOff}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {periodMovements.length > 0 && (
            <div className="overflow-x-auto border-t border-slate-100 pt-4">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b bg-slate-50 text-slate-600">
                    <th className="px-3 py-2">Дата</th>
                    <th className="px-3 py-2">Товар</th>
                    <th className="px-3 py-2">Тип</th>
                    <th className="px-3 py-2">Кількість</th>
                    <th className="px-3 py-2">Користувач</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {periodMovements.slice(0, 50).map((m) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {new Date(m.created_at).toLocaleString('uk-UA')}
                      </td>
                      <td className="px-3 py-2 font-medium">{m.product_name}</td>
                      <td className="px-3 py-2">
                        <MovementTypeBadge type={m.movement_type} />
                      </td>
                      <td className="px-3 py-2 font-semibold">{m.quantity}</td>
                      <td className="px-3 py-2">{m.username ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-800">Сповіщення про дефіцит</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCheckLowStock}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <BellRing className="h-4 w-4" />
              Перевірити залишки
            </button>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50"
            >
              <CheckCheck className="h-4 w-4" />
              Позначити всі прочитаними
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-2.5 font-semibold">Товар</th>
                <th className="px-4 py-2.5 font-semibold">SKU</th>
                <th className="px-4 py-2.5 font-semibold">Тип</th>
                <th className="px-4 py-2.5 font-semibold">Статус</th>
                <th className="px-4 py-2.5 font-semibold">Дата</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingAlerts ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Завантаження...
                  </td>
                </tr>
              ) : alerts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    Сповіщень немає
                  </td>
                </tr>
              ) : (
                alerts.map((a) => (
                  <tr key={a.id} className={a.is_read ? 'opacity-60' : ''}>
                    <td className="px-4 py-2.5 font-medium">{a.product_name}</td>
                    <td className="px-4 py-2.5 text-slate-500">{a.product_sku}</td>
                    <td className="px-4 py-2.5">
                      <AlertTypeBadge type={a.alert_type} />
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {a.is_read ? 'Прочитано' : 'Нове'}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">
                      {new Date(a.created_at).toLocaleString('uk-UA')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
