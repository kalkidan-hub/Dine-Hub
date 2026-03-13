import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { requireAuth, requireRole } from '../middleware/auth';
import { upload, deleteUpload } from '../middleware/upload';
import { generateDineInCode } from '../utils/checkin';
import type { Restaurant, PublicRestaurant, MenuItem } from '../types';

const router = Router();

const idParam = z.object({ id: z.coerce.number().int().positive() });

/** Strip the dine-in secret before sending to customers. */
function toPublic(r: Restaurant): PublicRestaurant {
  const { dine_in_code, dine_in_code_updated, ...rest } = r;
  return rest;
}

/** Public: list all restaurants */
router.get('/', (_req, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM restaurants ORDER BY name ASC')
    .all() as Restaurant[];
  res.json({ restaurants: rows.map(toPublic) });
});

/** Public: get one restaurant + its available menu */
router.get('/:id', (req, res, next) => {
  try {
    const { id } = idParam.parse(req.params);
    const db = getDb();

    const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(id) as
      | Restaurant
      | undefined;

    if (!restaurant) {
      return res.status(404).json({ error: 'Restaurant not found' });
    }

    const menu = db
      .prepare(
        'SELECT * FROM menu_items WHERE restaurant_id = ? AND is_available = 1 ORDER BY category, name'
      )
      .all(id) as MenuItem[];

    return res.json({ restaurant: toPublic(restaurant), menu });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /restaurants/dine-in-code
 * Owner-only. Generates (or rotates) the restaurant's dine-in presence code.
 * Returns the full restaurant record including the new code so the dashboard
 * can display it immediately.
 */
router.post(
  '/dine-in-code',
  requireAuth,
  requireRole('restaurant'),
  (req, res) => {
    const db = getDb();
    const restaurant = db
      .prepare('SELECT * FROM restaurants WHERE owner_id = ?')
      .get(req.user!.userId) as Restaurant | undefined;

    if (!restaurant) {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }

    const code = generateDineInCode();
    db.prepare(
      "UPDATE restaurants SET dine_in_code = ?, dine_in_code_updated = datetime('now') WHERE id = ?"
    ).run(code, restaurant.id);

    const updated = db
      .prepare('SELECT * FROM restaurants WHERE id = ?')
      .get(restaurant.id) as Restaurant;

    return res.json({ restaurant: updated });
  }
);

/**
 * POST /restaurants/image
 * Owner-only. Upload or replace the restaurant's cover image.
 */
router.post(
  '/image',
  requireAuth,
  requireRole('restaurant'),
  upload.single('image'),
  (req, res) => {
    const db = getDb();
    const restaurant = db
      .prepare('SELECT * FROM restaurants WHERE owner_id = ?')
      .get(req.user!.userId) as Restaurant | undefined;

    if (!restaurant) {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No image provided' });
    }

    // Delete old image if exists
    if (restaurant.image) {
      deleteUpload(restaurant.image);
    }

    db.prepare('UPDATE restaurants SET image = ? WHERE id = ?').run(
      req.file.filename,
      restaurant.id
    );

    const updated = db
      .prepare('SELECT * FROM restaurants WHERE id = ?')
      .get(restaurant.id) as Restaurant;

    return res.json({ restaurant: toPublic(updated) });
  }
);

/**
 * DELETE /restaurants/image
 * Owner-only. Remove the restaurant's cover image.
 */
router.delete(
  '/image',
  requireAuth,
  requireRole('restaurant'),
  (req, res) => {
    const db = getDb();
    const restaurant = db
      .prepare('SELECT * FROM restaurants WHERE owner_id = ?')
      .get(req.user!.userId) as Restaurant | undefined;

    if (!restaurant) {
      return res.status(404).json({ error: 'No restaurant associated with this account' });
    }

    if (restaurant.image) {
      deleteUpload(restaurant.image);
      db.prepare('UPDATE restaurants SET image = NULL WHERE id = ?').run(restaurant.id);
    }

    return res.status(204).send();
  }
);

export default router;
