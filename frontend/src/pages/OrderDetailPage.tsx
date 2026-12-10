import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, CheckCircle2, AlertTriangle, PackageCheck, Truck, XCircle } from 'lucide-react';
import { extractErrorMessage } from '../api/client';
import { inventoryApi, ordersApi } from '../api/endpoints';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { OrderStatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../hooks/useWebSocket';
import type { Order, OrderItem } from '../types';

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const orderId = Number(id);
  const { user } = useAuth();
  const isManager = user?.role === 'manager';

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [targetItem, setTargetItem] = useState<OrderItem | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [pickQty, setPickQty] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    setError(null);
    try {
      const res = await ordersApi.get(orderId);
      setOrder(res.data);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useWebSocket('orders', Boolean(orderId), (data) => {
    if (data.order_id === orderId) {
      loadOrder();
    }
  });

  const handleBarcodeMatchAndPick = useCallback(
    async (rawCode: string, qty = 1, expectedItem?: OrderItem | null) => {
      if (!order) return;
      const code = rawCode.trim();
      if (!code) return;

      setError(null);
      setSuccess(null);

      let matchedProductId: number | null = null;
      let matchedProductName = code;

      try {
        const res = await inventoryApi.lookupBarcode(code);
        matchedProductId = res.data.id;
        matchedProductName = res.data.name;
      } catch {
        try {
          const listRes = await inventoryApi.listProducts({ search: code, is_archived: 'false' });
          const exact = listRes.data.results.find(
            (p) => p.sku.toLowerCase() === code.toLowerCase() || p.barcode === code,
          );
          if (exact) {
            matchedProductId = exact.id;
            matchedProductName = exact.name;
          }
        } catch {
          // Handled below
        }
      }

      if (!matchedProductId) {
        setError(`Помилка сканування: товар із кодом «${code}» не знайдено в системі.`);
        return;
      }

      const items = order.items ?? [];
      const orderItem = items.find((i) => i.product === matchedProductId);

      if (!orderItem) {
        setError(
          `Помилка сканування: товар «${matchedProductName}» не входить до листа комплектації!`,
        );
        return;
      }

      if (expectedItem && expectedItem.id !== orderItem.id) {
        setError(
          `Помилка сканування: очікувався товар «${expectedItem.product_name}», а відскановано «${matchedProductName}».`,
        );
        return;
      }

      const remaining = orderItem.quantity_ordered - orderItem.quantity_picked;
      if (remaining <= 0) {
        setError(`Позиція «${orderItem.product_name}» вже повністю зібрана.`);
        return;
      }

      const pickAmount = Math.min(qty, remaining);
      setSubmitting(true);
      try {
        await ordersApi.pick(order.id, { order_item_id: orderItem.id, quantity: pickAmount });
        setSuccess(`Підтверджено збір: ${orderItem.product_name} (+${pickAmount} шт.)`);
        setManualCode('');
        await loadOrder();
      } catch (err) {
        setError(extractErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
    },
    [order, loadOrder],
  );

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleBarcodeMatchAndPick(manualCode, pickQty, null);
  };

  const handleScanDetected = useCallback(
    (code: string) => {
      setScannerOpen(false);
      const item = targetItem;
      setTargetItem(null);
      handleBarcodeMatchAndPick(code, 1, item);
    },
    [targetItem, handleBarcodeMatchAndPick],
  );

  const handleDirectPick = async (item: OrderItem, qty: number) => {
    if (!order) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await ordersApi.pick(order.id, { order_item_id: item.id, quantity: qty });
      setSuccess(`Зібрано: ${item.product_name} (+${qty} шт.)`);
      await loadOrder();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleShip = async () => {
    if (!order) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await ordersApi.ship(order.id);
      setSuccess(res.data.detail);
      await loadOrder();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!order) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await ordersApi.cancel(order.id);
      setSuccess(res.data.detail);
      await loadOrder();
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Завантаження замовлення...</div>;
  }

  if (!order) {
    return (
      <div className="space-y-3">
        <Link to="/orders" className="inline-flex items-center gap-1 text-sm text-blue-700">
          <ArrowLeft className="h-4 w-4" /> Назад до списку
        </Link>
        <div className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
          {error ?? 'Замовлення не знайдено.'}
        </div>
      </div>
    );
  }

  const canPick = order.status === 'reserved' || order.status === 'picking';
  const items = order.items ?? [];
  const allPicked = items.length > 0 && items.every((i) => i.is_picked);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          До списку замовлень
        </Link>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Замовлення №{order.number}
          </h1>
          <div className="text-xs text-slate-500 mt-1">
            Створено: {new Date(order.created_at).toLocaleString('uk-UA')}
            {order.created_by_username ? ` • ${order.created_by_username}` : ''}
          </div>
        </div>

        {order.status === 'shortage' && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>
              Нестача залишків на складі. Необхідне поповнення перед комплектацією.
            </span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{success}</span>
          </div>
        )}

        {canPick && (
          <form onSubmit={handleManualSubmit} className="flex flex-wrap gap-2">
            <input
              type="text"
              autoFocus
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Штрих-код або SKU (камера чи USB-сканер)..."
              className="flex-1 min-w-[160px] rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={1}
              value={pickQty}
              onChange={(e) => setPickQty(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 rounded-lg border border-slate-300 px-2 py-2 text-sm text-center"
            />
            <button
              type="submit"
              disabled={submitting || !manualCode.trim()}
              className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40"
            >
              Підтвердити
            </button>
            <button
              type="button"
              onClick={() => {
                setTargetItem(null);
                setScannerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d4b8f] px-3 py-2 text-xs font-semibold text-white hover:bg-[#173d75]"
            >
              <Camera className="h-4 w-4" />
              Сканер
            </button>
          </form>
        )}

        <div>
          <div className="text-sm font-bold text-slate-700 mb-2">To-Do List (Лист комплектації)</div>
          <div className="space-y-2.5">
            {items.map((item, idx) => {
              const remaining = item.quantity_ordered - item.quantity_picked;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3.5 transition ${
                    item.is_picked
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-slate-50/50 text-slate-900'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm sm:text-base">
                        {idx + 1}. {item.product_name}{' '}
                        <span
                          className={
                            item.is_picked ? 'text-emerald-700 font-bold' : 'text-slate-600 font-normal'
                          }
                        >
                          ({item.quantity_picked}/{item.quantity_ordered} зібрано)
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">SKU: {item.product_sku}</div>
                      {item.reservations.length > 0 && (
                        <div className="text-[11px] text-slate-500 mt-1">
                          Партії FIFO (першочергово):{' '}
                          {item.reservations
                            .map(
                              (r) =>
                                `партія #${r.batch} (${new Date(r.batch_received_at).toLocaleDateString('uk-UA')}): ${r.quantity} шт.`,
                            )
                            .join(', ')}
                        </div>
                      )}
                    </div>

                    {canPick && !item.is_picked && (
                      <div className="flex flex-col sm:flex-row gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setTargetItem(item);
                            setScannerOpen(true);
                          }}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100"
                        >
                          Сканувати
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleDirectPick(item, remaining)}
                          className="rounded-lg border border-emerald-600 bg-white px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                        >
                          +{remaining}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-2">
          {!isManager && (
            <button
              type="button"
              disabled={!allPicked && order.status !== 'ready'}
              className={`w-full rounded-xl py-3 text-sm font-bold transition ${
                order.status === 'ready' || allPicked
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <PackageCheck className="h-5 w-5" />
                {order.status === 'ready' || allPicked
                  ? 'Комплектацію завершено (Готово до відвантаження)'
                  : 'Завершити комплектацію'}
              </span>
            </button>
          )}

          {isManager && (
            <div className="flex flex-wrap gap-2">
              {order.status === 'ready' && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleShip}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Truck className="h-4 w-4" />
                  Відвантажити замовлення
                </button>
              )}
              {!['shipped', 'cancelled'].includes(order.status) && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCancel}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-600 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  Скасувати
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => {
          setScannerOpen(false);
          setTargetItem(null);
        }}
        onDetected={handleScanDetected}
        title={targetItem ? `Сканування: ${targetItem.product_name}` : 'Сканування позиції'}
      />
    </div>
  );
}
