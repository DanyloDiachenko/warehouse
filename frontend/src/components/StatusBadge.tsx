import type { AlertType, MovementType, OrderStatus } from '../types';

const ORDER_STATUS_META: Record<OrderStatus, { label: string; cls: string }> = {
  new: { label: 'Нове', cls: 'bg-slate-100 text-slate-700' },
  reserved: { label: 'Зарезервовано', cls: 'bg-blue-100 text-blue-700' },
  picking: { label: 'Комплектація', cls: 'bg-amber-100 text-amber-800' },
  ready: { label: 'Готово до відвантаження', cls: 'bg-emerald-100 text-emerald-700' },
  shipped: { label: 'Відвантажено', cls: 'bg-indigo-100 text-indigo-700' },
  shortage: { label: 'Нестача залишків', cls: 'bg-rose-100 text-rose-700' },
  cancelled: { label: 'Скасовано', cls: 'bg-slate-200 text-slate-600' },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = ORDER_STATUS_META[status] ?? { label: status, cls: 'bg-slate-100 text-slate-700' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

const MOVEMENT_LABELS: Record<MovementType, { label: string; cls: string }> = {
  receipt: { label: 'Приймання', cls: 'bg-emerald-100 text-emerald-700' },
  reservation: { label: 'Резервування', cls: 'bg-blue-100 text-blue-700' },
  shipment: { label: 'Відвантаження', cls: 'bg-indigo-100 text-indigo-700' },
  write_off: { label: 'Списання', cls: 'bg-rose-100 text-rose-700' },
  cancellation: { label: 'Скасування', cls: 'bg-slate-200 text-slate-700' },
};

export function MovementTypeBadge({ type }: { type: MovementType }) {
  const meta = MOVEMENT_LABELS[type] ?? { label: type, cls: 'bg-slate-100 text-slate-700' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

export function AlertTypeBadge({ type }: { type: AlertType }) {
  const isOut = type === 'out_of_stock';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
        isOut ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'
      }`}
    >
      {isOut ? 'Немає в наявності' : 'Низький залишок'}
    </span>
  );
}
