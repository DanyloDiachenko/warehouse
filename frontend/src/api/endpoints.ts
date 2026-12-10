import { apiClient, downloadBlob } from './client';
import type {
  Alert,
  AuditLog,
  Category,
  DashboardStats,
  Order,
  PaginatedResponse,
  Product,
  StockMovement,
  User,
  UserRole,
} from '../types';

export const authApi = {
  login: (username: string, password: string) =>
    apiClient.post<{ access: string; refresh: string }>('/auth/login/', { username, password }),

  logout: (refresh: string) => apiClient.post('/auth/logout/', { refresh }),

  me: () => apiClient.get<User>('/auth/me/'),

  requestPasswordReset: (email: string) =>
    apiClient.post<{ detail: string; uid?: string; token?: string }>('/auth/password-reset/', {
      email,
    }),

  confirmPasswordReset: (payload: { uid: string; token: string; new_password: string }) =>
    apiClient.post<{ detail: string }>('/auth/password-reset-confirm/', payload),
};

export const usersApi = {
  list: (page = 1) => apiClient.get<PaginatedResponse<User>>('/auth/users/', { params: { page } }),

  create: (payload: {
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    role: UserRole;
    password: string;
  }) => apiClient.post<User>('/auth/users/', payload),

  update: (
    id: number,
    payload: Partial<Pick<User, 'email' | 'first_name' | 'last_name' | 'role' | 'is_active'>>,
  ) => apiClient.patch<User>(`/auth/users/${id}/`, payload),

  resetPassword: (id: number, new_password: string) =>
    apiClient.post<{ detail: string }>(`/auth/users/${id}/reset-password/`, { new_password }),

  auditLog: (params?: { user?: string; action?: string; from?: string; to?: string; page?: number }) =>
    apiClient.get<PaginatedResponse<AuditLog>>('/auth/audit-log/', { params }),
};

export const inventoryApi = {
  listCategories: (page = 1) =>
    apiClient.get<PaginatedResponse<Category>>('/inventory/categories/', { params: { page } }),

  createCategory: (payload: { name: string; description?: string }) =>
    apiClient.post<Category>('/inventory/categories/', payload),

  updateCategory: (id: number, payload: { name: string; description?: string }) =>
    apiClient.patch<Category>(`/inventory/categories/${id}/`, payload),

  deleteCategory: (id: number) => apiClient.delete(`/inventory/categories/${id}/`),

  listProducts: (params?: {
    search?: string;
    category?: string;
    is_archived?: string;
    page?: number;
  }) => apiClient.get<PaginatedResponse<Product>>('/inventory/products/', { params }),

  getProduct: (id: number) => apiClient.get<Product>(`/inventory/products/${id}/`),

  createProduct: (payload: {
    name: string;
    sku: string;
    barcode: string;
    category: number;
    min_stock: number;
  }) => apiClient.post<Product>('/inventory/products/', payload),

  updateProduct: (
    id: number,
    payload: Partial<{
      name: string;
      sku: string;
      barcode: string;
      category: number;
      min_stock: number;
    }>,
  ) => apiClient.patch<Product>(`/inventory/products/${id}/`, payload),

  archiveProduct: (id: number) => apiClient.delete(`/inventory/products/${id}/`),

  lookupBarcode: (barcode: string) =>
    apiClient.post<Product>('/inventory/lookup/', { barcode }),

  receiveStock: (payload: { product_id: number; quantity: number }) =>
    apiClient.post<{ detail: string; batch_id: number; quantity: number }>(
      '/inventory/receive/',
      payload,
    ),

  writeOffStock: (payload: { product_id: number; quantity: number; reason: string }) =>
    apiClient.post<{ detail: string }>('/inventory/write-off/', payload),

  listMovements: (params?: {
    product?: string;
    type?: string;
    from?: string;
    to?: string;
    page?: number;
  }) => apiClient.get<PaginatedResponse<StockMovement>>('/inventory/movements/', { params }),
};

export const ordersApi = {
  list: (params?: { status?: string; page?: number }) =>
    apiClient.get<PaginatedResponse<Order>>('/orders/', { params }),

  get: (id: number) => apiClient.get<Order>(`/orders/${id}/`),

  create: (items: Array<{ product_id: number; quantity: number }>) =>
    apiClient.post<Order>('/orders/', { items }),

  pick: (orderId: number, payload: { order_item_id: number; quantity: number }) =>
    apiClient.post<{ detail: string }>(`/orders/${orderId}/pick/`, payload),

  ship: (orderId: number) =>
    apiClient.post<{ detail: string; number: string }>(`/orders/${orderId}/ship/`),

  cancel: (orderId: number) =>
    apiClient.post<{ detail: string; number: string }>(`/orders/${orderId}/cancel/`),
};

export const analyticsApi = {
  dashboard: () => apiClient.get<DashboardStats>('/analytics/dashboard/'),

  listAlerts: (params?: { unread?: 'true'; page?: number }) =>
    apiClient.get<PaginatedResponse<Alert>>('/analytics/alerts/', { params }),

  markAlertRead: (id: number) => apiClient.post<{ detail: string }>(`/analytics/alerts/${id}/read/`),

  markAllAlertsRead: () => apiClient.post<{ detail: string }>('/analytics/alerts/read-all/'),

  checkLowStock: () => apiClient.post<{ detail: string }>('/analytics/alerts/check/'),

  downloadStockExcel: () => downloadBlob('/analytics/reports/stock/excel/', 'stock_report.xlsx'),

  downloadStockPdf: () => downloadBlob('/analytics/reports/stock/pdf/', 'stock_report.pdf'),

  downloadMovementsExcel: (params?: { from?: string; to?: string }) =>
    downloadBlob('/analytics/reports/movements/excel/', 'movements_report.xlsx', params),
};
