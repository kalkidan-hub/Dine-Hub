import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { requireAuth } from '../middleware/auth';
import { generateCheckInCode, verifyDineInCode } from '../utils/checkin';
import type { Order, OrderItem, MenuItem, Restaurant } from '../types';

const router = Router();

router.use(requireAuth);

const orderItemInput = z.object({
  menu_item_id: z.number().int().positive(),
  quantity: z.number().int().min(1).max(50),
});

const createOrderSchema = z
  .object({
    restaurant_id: z.number().int().positive(),
    items: z.array(orderItemInput).min(1).max(50),
    fulfillment_type: z.enum(['delivery', 'dine_in']),
    delivery_address: z.string().min(1).max(500).optional(),
    table_number: z.string().min(1).max(20).optional(),
    use_check_in_code: z.boolean().optional(),
    presence_code: z.string().min(1).max(20).optional(),
    notes: z.string().max(1000).optional(),
  })
  .superRefine((d, ctx) => {
    if (d.fulfillment_type === 'delivery' && !d.delivery_address) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['delivery_address'],
        message: 'delivery_address required for delivery orders',
      });
    }
    if (d.fulfillment_type === 'dine_in') {
      if (!d.table_number && !d.use_check_in_code) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['table_number'],
          message: 'table_number or use_check_in_code required for dine_in orders',
        });
      }
      if (!d.presence_code) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['presence_code'],
          message: 'presence_code required for dine_in orders',
        });
      }
    }
  });

const updateOrderSchema = z.object({
  notes: z.string().max(1000).optional(),
  delivery_address: z.string().min(1).max(500).optional(),
  table_number: z.string().min(1).max(20).optional(),
});

const statusSchema = z.object({
  status: z.enum(['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled']),
});

const idParam = z.object({ id: z.coerce.number().int().positive() });

type OrderWithItems = Order & { items: OrderItem[]; restaurant_name?: string };

function hydrateOrder(order: Order): OrderWithItems {
  const db = getDb();
  const items = db
    .prepare('SELECT * FROM order_items WHERE order_id = ?')
    .all(order.id) as OrderItem[];
  const restaurant = db
    .prepare('SELECT name FROM restaurants WHERE id = ?')
    .get(order.restaurant_id) as { name: string } | undefined;
  return { ...order, items, restaurant_name: restaurant?.name };
}

/**
 * GET /orders
 * - customers: their own orders
 * - restaurants: orders placed at their restaurant
 */
router.get('/', (req, res) => {
  const db = getDb();
  const user = req.user!;

  let orders: Order[];

  if (user.role === 'customer') {
    orders = db
      .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
      .all(user.userId) as Order[];
  } else {
    const restaurant = db
      .prepare('SELECT id FROM restaurants WHERE owner_id = ?')
      .get(user.userId) as { id: number } | undefined;

    if (!restaurant) {
      return res.json({ orders: [] });
    }

    orders = db
      .prepare('SELECT * FROM orders WHERE restaurant_id = ? ORDER BY created_at DESC')
      .all(restaurant.id) as Order[];
  }

  return res.json({ orders: orders.map(hydrateOrder) });
});

/** POST /orders — customers only */
router.post('/', (req, res, next) => {
  try {
    if (req.user!.role !== 'customer') {
      return res.status(403).json({ error: 'Only customers can create orders' });
    }

    const body = createOrderSchema.parse(req.body);
    const db = getDb();

    // Verify restaurant exists
    const restaurant = db
      .prepare('SELECT * FROM restaurants WHERE id = ?')
      .get(body.restaurant_id) as Restaurant | undefined;
    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    // Verify dine-in presence: the customer must supply the code
    // currently displayed inside the restaurant.
    if (body.fulfillment_type === 'dine_in') {
      if (!restaurant.dine_in_code) {
        return res.status(409).json({
          error: 'This restaurant has not enabled dine-in ordering yet',
        });
      }
      if (!verifyDineInCode(restaurant.dine_in_code, body.presence_code!)) {
        return res.status(403).json({
          error: 'Invalid dine-in code. Check the code displayed at your table or ask a staff member.',
        });
      }
    }

    // Fetch menu items, verify they belong to restaurant and are available
    const menuItemIds = body.items.map((i) => i.menu_item_id);
    const placeholders = menuItemIds.map(() => '?').join(',');
    const menuItems = db
      .prepare(
        `SELECT * FROM menu_items WHERE id IN (${placeholders}) AND restaurant_id = ? AND is_available = 1`
      )
      .all(...menuItemIds, body.restaurant_id) as MenuItem[];

    const menuMap = new Map(menuItems.map((m) => [m.id, m]));

    for (const reqItem of body.items) {
      if (!menuMap.has(reqItem.menu_item_id)) {
        return res.status(400).json({
          error: `Menu item ${reqItem.menu_item_id} not found, unavailable, or belongs to another restaurant`,
        });
      }
    }

    // Compute total server-side (never trust client prices)
    let totalCents = 0;
    for (const reqItem of body.items) {
      const m = menuMap.get(reqItem.menu_item_id)!;
      totalCents += m.price * reqItem.quantity;
    }

    // Determine fulfillment details
    let deliveryAddress: string | null = null;
    let tableNumber: string | null = null;
    let checkInCode: string | null = null;

    if (body.fulfillment_type === 'delivery') {
      deliveryAddress = body.delivery_address!.trim();
    } else {
      if (body.table_number) {
        tableNumber = body.table_number.trim();
      } else {
        checkInCode = generateCheckInCode();
      }
    }

    // Insert transactionally
    const order = db.transaction(() => {
      const orderInfo = db
        .prepare(
          `INSERT INTO orders
           (customer_id, restaurant_id, fulfillment_type, delivery_address, table_number, check_in_code, total_cents, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.userId,
          body.restaurant_id,
          body.fulfillment_type,
          deliveryAddress,
          tableNumber,
          checkInCode,
          totalCents,
          body.notes ?? null
        );

      const orderId = orderInfo.lastInsertRowid as number;

      const insertItem = db.prepare(
        `INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price_cents, item_name)
         VALUES (?, ?, ?, ?, ?)`
      );

      for (const reqItem of body.items) {
        const m = menuMap.get(reqItem.menu_item_id)!;
        insertItem.run(orderId, m.id, reqItem.quantity, m.price, m.name);
      }

      return db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Order;
    })();

    return res.status(201).json({ order: hydrateOrder(order) });
  } catch (err) {
    return next(err);
  }
});

/** GET /orders/:id — accessible by the customer who placed it OR the owning restaurant */
router.get('/:id', (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const db = getDb();
    const user = req.user!;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Order | undefined;
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (user.role === 'customer') {
      if (order.customer_id !== user.userId) {
        return res.status(403).json({ error: 'Forbidden' });
      }
    } else {
      const restaurant = db
        .prepare('SELECT id FROM restaurants WHERE owner_id = ?')
        .get(user.userId) as { id: number } | undefined;
      if (!restaurant || restaurant.id !== order.restaurant_id) {
        return res.status(403).json({ error: 'Forbidden' });
      }
    }

    return res.json({ order: hydrateOrder(order) });
  } catch (err) {
    return next(err);
  }
});

/** PATCH /orders/:id — customer edits notes/address/table while still pending */
router.patch('/:id', (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const body = updateOrderSchema.parse(req.body);
    const db = getDb();
    const user = req.user!;

    if (user.role !== 'customer') {
      return res.status(403).json({ error: 'Only customers can edit orders' });
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE id = ? AND customer_id = ?')
      .get(id, user.userId) as Order | undefined;

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status !== 'pending') {
      return res.status(409).json({ error: 'Order can only be edited while pending' });
    }

    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    if (body.notes !== undefined) {
      fields.push('notes = ?');
      values.push(body.notes);
    }
    if (body.delivery_address !== undefined && order.fulfillment_type === 'delivery') {
      fields.push('delivery_address = ?');
      values.push(body.delivery_address.trim());
    }
    if (body.table_number !== undefined && order.fulfillment_type === 'dine_in') {
      fields.push('table_number = ?');
      values.push(body.table_number.trim());
      fields.push('check_in_code = NULL');
    }

    if (fields.length === 0) {
      return res.json({ order: hydrateOrder(order) });
    }

    fields.push("updated_at = datetime('now')");
    values.push(id);

    db.prepare(`UPDATE orders SET ${fields.join(', ')} WHERE id = ?`).run(...values);

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Order;
    return res.json({ order: hydrateOrder(updated) });
  } catch (err) {
    return next(err);
  }
});

/** PATCH /orders/:id/status — restaurants advance status; customers cancel pending */
router.patch('/:id/status', (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const { status } = statusSchema.parse(req.body);
    const db = getDb();
    const user = req.user!;

    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Order | undefined;
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (user.role === 'customer') {
      if (order.customer_id !== user.userId) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      if (status !== 'cancelled') {
        return res.status(403).json({ error: 'Customers may only cancel orders' });
      }
      if (order.status !== 'pending') {
        return res.status(409).json({ error: 'Only pending orders can be cancelled' });
      }
    } else {
      const restaurant = db
        .prepare('SELECT id FROM restaurants WHERE owner_id = ?')
        .get(user.userId) as { id: number } | undefined;
      if (!restaurant || restaurant.id !== order.restaurant_id) {
        return res.status(403).json({ error: 'Forbidden' });
      }
    }

    db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
      status,
      id
    );

    const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Order;
    return res.json({ order: hydrateOrder(updated) });
  } catch (err) {
    return next(err);
  }
});

/** DELETE /orders/:id — customer hard-deletes a pending or cancelled order */
router.delete('/:id', (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const db = getDb();
    const user = req.user!;

    if (user.role !== 'customer') {
      return res.status(403).json({ error: 'Only customers can delete orders' });
    }

    const order = db
      .prepare('SELECT * FROM orders WHERE id = ? AND customer_id = ?')
      .get(id, user.userId) as Order | undefined;

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status !== 'pending' && order.status !== 'cancelled') {
      return res
        .status(409)
        .json({ error: 'Only pending or cancelled orders can be deleted' });
    }

    db.prepare('DELETE FROM orders WHERE id = ?').run(id);
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
});

export default router;
