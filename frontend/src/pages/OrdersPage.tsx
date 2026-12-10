import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, Trash2, X } from 'lucide-react';
import { extractErrorMessage } from '../api/client';
import { inventoryApi, ordersApi } from '../api/endpoints';
import { OrderStatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../hooks/useWebSocket';
import type { Order, OrderStatus, Product } from '../types';

const STATUS_TABS: Array<{ value: '' | OrderStatus; label: string }> = [
  { value: '', label: 'Усі' },
  { value: 'reserved', label: 'Зарезервовано' },
  { value: 'picking', label: 'Комплектація' },
  { value: 'ready', label: 'Готово' },
  { value: 'shortage', label: 'Нестача' },
  { value: 'shipped', label: 'Відвантажено' },
  { value: 'cancelled', label: 'Скасовано' },
];

export function OrdersPage() {
  const { user } = useAuth();
  const isManager = user?.role === 'manager';

  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<'' | OrderStatus>('');
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [draftItems, setDraftItems] = useState<Array<{ product_id: number; quantity: number }>>([
    { product_id: 0, quantity: 1 },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await ordersApi.list({
        status: statusFilter || undefined,
        page,
      });
      setOrders(res.data.results);
      setCount(res.data.count);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useWebSocket('orders', true, () => {
    loadOrders();
  });

  const openCreateModal = async () => {
    setError(null);
    try {
      const res = await inventoryApi.listProducts({ is_archived: 'false' });
      const list = res.data.results;
      setProducts(list);
      setDraftItems([{ product_id: list[0]?.id ?? 0, quantity: 1 }]);
      setCreateOpen(true);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const valid = draftItems.filter((i) => i.product_id > 0 && i.quantity >= 1);
    if (valid.length === 0) return;
    setSubmitting(true);
    try {
      await ordersApi.create(valid);
      setCreateOpen(false);
      await loadOrders();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          {isManager ? 'Замовлення' : 'Листи комплектації'}
        </h1>
        {isManager && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1d4b8f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#173d75]"
          >
            <Plus className="h-4 w-4" />
            Створити замовлення
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {STATUS_TABS.map((t) => (
          <button
            key={t.value || 'all'}
            type="button"
            onClick={() => {
              setPage(1);
              setStatusFilter(t.value);
            }}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
              statusFilter === t.value
                ? 'bg-[#152238] text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {loading ? (
          <div className="rounded-xl bg-white p-8 text-center text-sm text-slate-500 border border-slate-200">
            Завантаження...
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center text-sm text-slate-500 border border-slate-200">
            Замовлень не знайдено
          </div>
        ) : (
          orders.map((order) => (
            <Link
              key={order.id}
              to={`/orders/${order.id}`}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-blue-300 transition"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">Замовлення №{order.number}</span>
                  <OrderStatusBadge status={order.status} />
                </div>
                <div className="text-xs text-slate-500">
                  Позицій: {order.items_count ?? 0} •{' '}
                  {new Date(order.created_at).toLocaleString('uk-UA')}
                </div>
              </div>
              <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" />
            </Link>
          ))
        )}
      </div>

      {count > 25 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>Всього: {count}</span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-300 bg-white px-3 py-1 disabled:opacity-40"
            >
              Назад
            </button>
            <button
              type="button"
              disabled={page * 25 >= count}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-slate-300 bg-white px-3 py-1 disabled:opacity-40"
            >
              Далі
            </button>
          </div>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900">
                Нове замовлення (FIFO-резервування)
              </h2>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateOrder} className="space-y-3">
              <div className="max-h-72 overflow-y-auto space-y-2">
                {draftItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={item.product_id}
                      onChange={(e) => {
                        const next = [...draftItems];
                        next[idx].product_id = Number(e.target.value);
                        setDraftItems(next);
                      }}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku}) — доступно: {p.total_available ?? 0}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => {
                        const next = [...draftItems];
                        next[idx].quantity = Math.max(1, Number(e.target.value) || 1);
                        setDraftItems(next);
                      }}
                      className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm text-center"
                    />
                    {draftItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDraftItems(draftItems.filter((_, i) => i !== idx))}
                        className="p-2 text-rose-500 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  setDraftItems([
                    ...draftItems,
                    { product_id: products[0]?.id ?? 0, quantity: 1 },
                  ])
                }
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                + Додати позицію
              </button>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#1d4b8f] px-4 py-2 text-sm font-semibold text-white"
                >
                  {submitting ? 'Створення...' : 'Створити замовлення'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
