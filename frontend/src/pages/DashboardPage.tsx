import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import { extractErrorMessage } from '../api/client';
import { analyticsApi, inventoryApi } from '../api/endpoints';
import { useWebSocket } from '../hooks/useWebSocket';
import type { DashboardStats, Product, StockMovement } from '../types';

const STATUS_UA: Record<string, string> = {
  new: 'Нові',
  reserved: 'Резерв',
  picking: 'Комплект.',
  ready: 'Готові',
  shipped: 'Відвантаж.',
  shortage: 'Нестача',
  cancelled: 'Скасовано',
};

const WEEKDAYS_UA = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [weeklyData, setWeeklyData] = useState<Array<{ day: string; qty: number }>>([]);
  const [categoryData, setCategoryData] = useState<Array<{ category: string; stock: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const fromDate = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const [dashRes, movRes, prodRes] = await Promise.all([
        analyticsApi.dashboard(),
        inventoryApi.listMovements({ from: fromDate, page: 1 }),
        inventoryApi.listProducts({ is_archived: 'false', page: 1 }),
      ]);
      setStats(dashRes.data);

      const movements: StockMovement[] = [...movRes.data.results];
      if (movRes.data.next) {
        const second = await inventoryApi.listMovements({ from: fromDate, page: 2 });
        movements.push(...second.data.results);
      }

      const dayBuckets: Array<{ iso: string; day: string; qty: number }> = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
        const iso = d.toISOString().slice(0, 10);
        dayBuckets.push({ iso, day: WEEKDAYS_UA[d.getDay()], qty: 0 });
      }

      movements.forEach((m) => {
        const iso = m.created_at.slice(0, 10);
        const bucket = dayBuckets.find((b) => b.iso === iso);
        if (bucket) {
          bucket.qty += m.quantity;
        }
      });
      setWeeklyData(dayBuckets.map(({ day, qty }) => ({ day, qty })));

      const allProducts: Product[] = [...prodRes.data.results];
      let nextPage = prodRes.data.next ? 2 : 0;
      while (nextPage > 0 && nextPage <= 5) {
        const extra = await inventoryApi.listProducts({ is_archived: 'false', page: nextPage });
        allProducts.push(...extra.data.results);
        nextPage = extra.data.next ? nextPage + 1 : 0;
      }

      const byCat: Record<string, number> = {};
      allProducts.forEach((p) => {
        const cat = p.category_name || 'Інше';
        byCat[cat] = (byCat[cat] ?? 0) + (p.total_available ?? 0);
      });
      setCategoryData(
        Object.entries(byCat).map(([category, stock]) => ({ category, stock })),
      );
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useWebSocket('inventory', true, loadData);
  useWebSocket('orders', true, loadData);
  useWebSocket('alerts', true, loadData);

  const statusChartData = stats
    ? Object.entries(stats.orders_by_status).map(([key, value]) => ({
        status: STATUS_UA[key] ?? key,
        count: value,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Дашборд</h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => analyticsApi.downloadStockPdf()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1d4b8f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173d75]"
          >
            <Download className="h-4 w-4" />
            Експорт PDF
          </button>
          <button
            type="button"
            onClick={() => analyticsApi.downloadStockExcel()}
            className="inline-flex items-center gap-2 rounded-lg border border-[#1d4b8f] bg-white px-4 py-2 text-sm font-semibold text-[#1d4b8f] hover:bg-blue-50"
          >
            <Download className="h-4 w-4" />
            Експорт Excel
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading || !stats ? (
        <div className="rounded-xl bg-white p-8 text-center text-sm text-slate-500 border border-slate-200">
          Завантаження аналітики...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-sm font-medium text-slate-500">Всього товарів</div>
              <div className="mt-2 text-3xl font-bold text-slate-900">{stats.products_total}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-sm font-medium text-slate-500">Замовлень всього</div>
              <div className="mt-2 text-3xl font-bold text-slate-900">{stats.orders_total}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-sm font-medium text-slate-500">Замовлень за місяць</div>
              <div className="mt-2 text-3xl font-bold text-slate-900">{stats.orders_this_month}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-sm font-medium text-slate-500">Непрочитані сповіщення</div>
              <div className="mt-2 text-3xl font-bold text-rose-600">{stats.unread_alerts}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-800 mb-4">Рух товарів за тиждень</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="qty"
                      name="Кількість"
                      stroke="#1d4b8f"
                      fill="#bfdbfe"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-800 mb-4">
                Товари з критичним залишком
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 font-semibold">Товар</th>
                      <th className="py-2 font-semibold">SKU</th>
                      <th className="py-2 font-semibold">Залишок</th>
                      <th className="py-2 font-semibold">Мін.</th>
                      <th className="py-2 font-semibold">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {stats.low_stock_products.length === 0 &&
                    stats.out_of_stock_products.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          Критичних залишків немає
                        </td>
                      </tr>
                    ) : (
                      <>
                        {stats.out_of_stock_products.map((p) => (
                          <tr key={`out-${p.id}`}>
                            <td className="py-2 font-medium text-slate-900">{p.name}</td>
                            <td className="py-2 text-slate-500">{p.sku}</td>
                            <td className="py-2 font-semibold text-rose-600">0</td>
                            <td className="py-2 text-slate-500">—</td>
                            <td className="py-2 font-semibold text-rose-600">0%</td>
                          </tr>
                        ))}
                        {stats.low_stock_products.map((p) => {
                          const avail = p.available ?? 0;
                          const pct =
                            p.min_stock > 0 ? Math.round((avail / p.min_stock) * 100) : 0;
                          return (
                            <tr key={`low-${p.id}`}>
                              <td className="py-2 font-medium text-slate-900">{p.name}</td>
                              <td className="py-2 text-slate-500">{p.sku}</td>
                              <td className="py-2 font-semibold text-amber-700">{avail}</td>
                              <td className="py-2 text-slate-500">{p.min_stock}</td>
                              <td className="py-2 font-semibold text-rose-600">{pct}%</td>
                            </tr>
                          );
                        })}
                      </>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-800 mb-4">Залишки за категоріями</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="category" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="stock" name="Залишок (шт.)" fill="#0f766e" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-slate-800 mb-4">Замовлення за статусами</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="status" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Замовлень" fill="#1d4b8f" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
