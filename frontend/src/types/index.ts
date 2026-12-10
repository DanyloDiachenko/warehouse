export type UserRole = 'manager' | 'storekeeper';

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Category {
  id: number;
  name: string;
  description: string;
  created_at: string;
}

export interface Batch {
  id: number;
  product: number;
  quantity_received: number;
  quantity_available: number;
  received_at: string;
  received_by: number | null;
  received_by_username: string | null;
}

export interface Product {
  id: number;
  name: string;
  sku: string;
  barcode: string;
  category: number;
  category_name: string;
  min_stock: number;
  is_archived: boolean;
  total_available: number | null;
  created_at: string;
  updated_at: string;
  batches?: Batch[];
}

export type MovementType =
  | 'receipt'
  | 'reservation'
  | 'shipment'
  | 'write_off'
  | 'cancellation';

export interface StockMovement {
  id: number;
  product: number;
  product_name: string;
  batch: number | null;
  movement_type: MovementType;
  quantity: number;
  reason: string;
  user: number | null;
  username: string | null;
  order: number | null;
  created_at: string;
}

export type OrderStatus =
  | 'new'
  | 'reserved'
  | 'picking'
  | 'ready'
  | 'shipped'
  | 'shortage'
  | 'cancelled';

export interface Reservation {
  id: number;
  batch: number;
  batch_received_at: string;
  quantity: number;
  created_at: string;
}

export interface OrderItem {
  id: number;
  product: number;
  product_name: string;
  product_sku: string;
  quantity_ordered: number;
  quantity_picked: number;
  is_picked: boolean;
  reservations: Reservation[];
}

export interface Order {
  id: number;
  number: string;
  status: OrderStatus;
  created_by: number | null;
  created_by_username: string | null;
  assigned_to: number | null;
  assigned_to_username: string | null;
  items_count?: number;
  items?: OrderItem[];
  created_at: string;
  updated_at: string;
}

export type AlertType = 'low_stock' | 'out_of_stock';

export interface Alert {
  id: number;
  product: number;
  product_name: string;
  product_sku: string;
  alert_type: AlertType;
  is_read: boolean;
  created_at: string;
}

export interface LowStockProduct {
  id: number;
  name: string;
  sku: string;
  min_stock: number;
  available: number | null;
}

export interface OutOfStockProduct {
  id: number;
  name: string;
  sku: string;
}

export interface DashboardStats {
  products_total: number;
  orders_total: number;
  orders_this_month: number;
  orders_by_status: Record<string, number>;
  movements_this_month: Record<string, number>;
  low_stock_products: LowStockProduct[];
  out_of_stock_products: OutOfStockProduct[];
  unread_alerts: number;
}

export interface AuditLog {
  id: number;
  user: number | null;
  username: string | null;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}
