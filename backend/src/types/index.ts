export type UserRole = 'customer' | 'restaurant';

export interface User {
  id: number;
  email: string;
  password_hash: string;
  name: string;
  role: UserRole;
  created_at: string;
}

export type PublicUser = Omit<User, 'password_hash'>;

export interface Restaurant {
  id: number;
  owner_id: number;
  name: string;
  description: string | null;
  address: string;
  phone: string | null;
  image: string | null;
  dine_in_code: string | null;
  dine_in_code_updated: string | null;
  created_at: string;
}

/** Restaurant shape returned to customers — strips the dine-in secret. */
export type PublicRestaurant = Omit<Restaurant, 'dine_in_code' | 'dine_in_code_updated'>;

export interface MenuItem {
  id: number;
  restaurant_id: number;
  name: string;
  description: string | null;
  price: number; // stored in cents
  category: string;
  image: string | null;
  is_available: 0 | 1;
  created_at: string;
  updated_at: string;
}

export type OrderStatus = 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled';
export type FulfillmentType = 'delivery' | 'dine_in';

export interface Order {
  id: number;
  customer_id: number;
  restaurant_id: number;
  status: OrderStatus;
  fulfillment_type: FulfillmentType;
  delivery_address: string | null;
  table_number: string | null;
  check_in_code: string | null;
  total_cents: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  menu_item_id: number;
  quantity: number;
  unit_price_cents: number;
  item_name: string;
}

export interface AuthPayload {
  userId: number;
  role: UserRole;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}
