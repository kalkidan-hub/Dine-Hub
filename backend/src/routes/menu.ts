import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { requireAuth, requireRole } from '../middleware/auth';
import { upload, deleteUpload } from '../middleware/upload';
import type { Restaurant, MenuItem } from '../types';

const router = Router();

// All menu management routes require an authenticated restaurant owner.
router.use(requireAuth, requireRole('restaurant'));

const createItemSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(1000).optional(),
  price: z.number().int().min(0), // cents
  category: z.string().min(1).max(50).default('Main'),
  is_available: z.boolean().default(true),
});

const updateItemSchema = createItemSchema.partial();
const idParam = z.object({ id: z.coerce.number().int().positive() });

/** Helper: resolve the caller's restaurant or throw 404. */
function getOwnRestaurant(userId: number): Restaurant {
  const db = getDb();
  const r = db.prepare('SELECT * FROM restaurants WHERE owner_id = ?').get(userId) as
    | Restaurant
    | undefined;
  if (!r) {
    const err = new Error('RESTAURANT_NOT_FOUND');
    (err as Error & { status?: number }).status = 404;
    throw err;
  }
  return r;
}

/** GET /menu — list ALL items (including unavailable) for the owner's restaurant */
router.get('/', (req, res, next) => {
  try {
    const restaurant = getOwnRestaurant(req.user!.userId);
    const db = getDb();
    const items = db
      .prepare('SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY category, name')
      .all(restaurant.id) as MenuItem[];
    res.json({ restaurant, items });
  } catch (err) {
    if ((err as Error).message === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }
    return next(err);
  }
});

/** POST /menu — create a menu item */
router.post('/', (req, res, next) => {
  try {
    const body = createItemSchema.parse(req.body);
    const restaurant = getOwnRestaurant(req.user!.userId);
    const db = getDb();

    const info = db
      .prepare(
        `INSERT INTO menu_items (restaurant_id, name, description, price, category, is_available)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        restaurant.id,
        body.name.trim(),
        body.description ?? null,
        body.price,
        body.category,
        body.is_available ? 1 : 0
      );

    const item = db
      .prepare('SELECT * FROM menu_items WHERE id = ?')
      .get(info.lastInsertRowid) as MenuItem;

    res.status(201).json({ item });
  } catch (err) {
    if ((err as Error).message === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }
    return next(err);
  }
});

/** GET /menu/:id — read single item (owner only) */
router.get('/:id', (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const restaurant = getOwnRestaurant(req.user!.userId);
    const db = getDb();

    const item = db
      .prepare('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?')
      .get(id, restaurant.id) as MenuItem | undefined;

    if (!item) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    return res.json({ item });
  } catch (err) {
    if ((err as Error).message === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }
    return next(err);
  }
});

/** PATCH /menu/:id — partial update */
router.patch('/:id', (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const body = updateItemSchema.parse(req.body);
    const restaurant = getOwnRestaurant(req.user!.userId);
    const db = getDb();

    const existing = db
      .prepare('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?')
      .get(id, restaurant.id) as MenuItem | undefined;

    if (!existing) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    if (body.name !== undefined) {
      fields.push('name = ?');
      values.push(body.name.trim());
    }
    if (body.description !== undefined) {
      fields.push('description = ?');
      values.push(body.description);
    }
    if (body.price !== undefined) {
      fields.push('price = ?');
      values.push(body.price);
    }
    if (body.category !== undefined) {
      fields.push('category = ?');
      values.push(body.category);
    }
    if (body.is_available !== undefined) {
      fields.push('is_available = ?');
      values.push(body.is_available ? 1 : 0);
    }

    if (fields.length === 0) {
      return res.json({ item: existing });
    }

    fields.push("updated_at = datetime('now')");
    values.push(id, restaurant.id);

    db.prepare(
      `UPDATE menu_items SET ${fields.join(', ')} WHERE id = ? AND restaurant_id = ?`
    ).run(...values);

    const updated = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) as MenuItem;
    return res.json({ item: updated });
  } catch (err) {
    if ((err as Error).message === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }
    return next(err);
  }
});

/** DELETE /menu/:id */
router.delete('/:id', (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const restaurant = getOwnRestaurant(req.user!.userId);
    const db = getDb();

    const info = db
      .prepare('DELETE FROM menu_items WHERE id = ? AND restaurant_id = ?')
      .run(id, restaurant.id);

    if (info.changes === 0) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    return res.status(204).send();
  } catch (err) {
    if ((err as Error).message === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }
    return next(err);
  }
});

/** POST /menu/:id/image — upload or replace item image */
router.post('/:id/image', upload.single('image'), (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const restaurant = getOwnRestaurant(req.user!.userId);
    const db = getDb();

    const item = db
      .prepare('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?')
      .get(id, restaurant.id) as MenuItem | undefined;

    if (!item) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No image provided' });
    }

    if (item.image) {
      deleteUpload(item.image);
    }

    db.prepare("UPDATE menu_items SET image = ?, updated_at = datetime('now') WHERE id = ?").run(
      req.file.filename,
      id
    );

    const updated = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) as MenuItem;
    return res.json({ item: updated });
  } catch (err) {
    if ((err as Error).message === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }
    return next(err);
  }
});

/** DELETE /menu/:id/image — remove item image */
router.delete('/:id/image', (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const restaurant = getOwnRestaurant(req.user!.userId);
    const db = getDb();

    const item = db
      .prepare('SELECT * FROM menu_items WHERE id = ? AND restaurant_id = ?')
      .get(id, restaurant.id) as MenuItem | undefined;

    if (!item) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    if (item.image) {
      deleteUpload(item.image);
      db.prepare("UPDATE menu_items SET image = NULL, updated_at = datetime('now') WHERE id = ?").run(id);
    }

    return res.status(204).send();
  } catch (err) {
    if ((err as Error).message === 'RESTAURANT_NOT_FOUND') {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }
    return next(err);
  }
});

export default router;
