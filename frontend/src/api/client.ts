import type {
  AuthResponse,
  User,
  Restaurant,
  PublicRestaurant,
  MenuItem,
  Order,
  OrderStatus,
  FulfillmentType,
} from '../types';

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const UPLOADS_BASE = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace('/api', '/uploads')
  : '/uploads';
const TOKEN_KEY = 'dinehub_token';

/** Build a full URL for an uploaded image filename (or null for no image). */
export function imageUrl(filename: string | null | undefined): string | null {
  if (!filename) return null;
  return `${UPLOADS_BASE}/${filename}`;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

interface ApiError {
  error: string;
  details?: unknown;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const err = data as ApiError;
    throw new Error(err.error || `Request failed: ${res.status}`);
  }

  return data as T;
}

/** Upload a file via multipart/form-data — used for image endpoints. */
async function uploadFile<T>(path: string, file: File, fieldName = 'image'): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const form = new FormData();
  form.append(fieldName, file);

  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers,
    body: form,
  });

  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data as ApiError;
    throw new Error(err.error || `Upload failed: ${res.status}`);
  }
  return data as T;
}

// ---- Auth ----
export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  role: 'customer' | 'restaurant';
  restaurant?: {
    name: string;
    description?: string;
    address: string;
    phone?: string;
  };
}

export const api = {
  register: (body: RegisterInput) =>
    request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<{ user: User; restaurant: Restaurant | null }>('/auth/me'),

  // ---- Restaurants (public) ----
  listRestaurants: () => request<{ restaurants: PublicRestaurant[] }>('/restaurants'),

  getRestaurant: (id: number) =>
    request<{ restaurant: PublicRestaurant; menu: MenuItem[] }>(`/restaurants/${id}`),

  // ---- Restaurants (owner) ----
  regenerateDineInCode: () =>
    request<{ restaurant: Restaurant }>('/restaurants/dine-in-code', {
      method: 'POST',
    }),

  uploadRestaurantImage: (file: File) =>
    uploadFile<{ restaurant: PublicRestaurant }>('/restaurants/image', file),

  deleteRestaurantImage: () =>
    request<void>('/restaurants/image', { method: 'DELETE' }),

  // ---- Menu (restaurant owner) ----
  listMenu: () => request<{ restaurant: Restaurant; items: MenuItem[] }>('/menu'),

  createMenuItem: (body: {
    name: string;
    description?: string;
    price: number;
    category: string;
    is_available: boolean;
  }) =>
    request<{ item: MenuItem }>('/menu', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateMenuItem: (
    id: number,
    body: Partial<{
      name: string;
      description: string;
      price: number;
      category: string;
      is_available: boolean;
    }>
  ) =>
    request<{ item: MenuItem }>(`/menu/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteMenuItem: (id: number) =>
    request<void>(`/menu/${id}`, { method: 'DELETE' }),

  uploadMenuItemImage: (id: number, file: File) =>
    uploadFile<{ item: MenuItem }>(`/menu/${id}/image`, file),

  deleteMenuItemImage: (id: number) =>
    request<void>(`/menu/${id}/image`, { method: 'DELETE' }),

  // ---- Orders ----
  listOrders: () => request<{ orders: Order[] }>('/orders'),

  createOrder: (body: {
    restaurant_id: number;
    items: { menu_item_id: number; quantity: number }[];
    fulfillment_type: FulfillmentType;
    delivery_address?: string;
    table_number?: string;
    use_check_in_code?: boolean;
    presence_code?: string;
    notes?: string;
  }) =>
    request<{ order: Order }>('/orders', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateOrder: (
    id: number,
    body: { notes?: string; delivery_address?: string; table_number?: string }
  ) =>
    request<{ order: Order }>(`/orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  updateOrderStatus: (id: number, status: OrderStatus) =>
    request<{ order: Order }>(`/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteOrder: (id: number) =>
    request<void>(`/orders/${id}`, { method: 'DELETE' }),
};
