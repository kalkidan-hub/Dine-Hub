import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db';
import { hashPassword, verifyPassword, signToken } from '../utils/auth';
import { requireAuth } from '../middleware/auth';
import type { User, Restaurant, PublicUser } from '../types';

const router = Router();

const registerSchema = z
  .object({
    email: z.string().email().max(255),
    password: z.string().min(8).max(128),
    name: z.string().min(1).max(100),
    role: z.enum(['customer', 'restaurant']),
    restaurant: z
      .object({
        name: z.string().min(1).max(100),
        description: z.string().max(1000).optional(),
        address: z.string().min(1).max(500),
        phone: z.string().max(30).optional(),
      })
      .optional(),
  })
  .refine((d) => d.role !== 'restaurant' || d.restaurant, {
    message: 'Restaurant details required when role is restaurant',
    path: ['restaurant'],
  });

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function toPublicUser(u: User): PublicUser {
  const { password_hash, ...rest } = u;
  return rest;
}

router.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const db = getDb();

    const email = body.email.toLowerCase().trim();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const passwordHash = await hashPassword(body.password);

    const result = db.transaction(() => {
      const userInfo = db
        .prepare(
          'INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)'
        )
        .run(email, passwordHash, body.name.trim(), body.role);

      const userId = userInfo.lastInsertRowid as number;

      let restaurant: Restaurant | null = null;
      if (body.role === 'restaurant' && body.restaurant) {
        const r = body.restaurant;
        const rInfo = db
          .prepare(
            'INSERT INTO restaurants (owner_id, name, description, address, phone) VALUES (?, ?, ?, ?, ?)'
          )
          .run(userId, r.name.trim(), r.description ?? null, r.address.trim(), r.phone ?? null);
        restaurant = db
          .prepare('SELECT * FROM restaurants WHERE id = ?')
          .get(rInfo.lastInsertRowid) as Restaurant;
      }

      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as User;
      return { user, restaurant };
    })();

    const token = signToken({ userId: result.user.id, role: result.user.role });

    return res.status(201).json({
      token,
      user: toPublicUser(result.user),
      restaurant: result.restaurant,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const db = getDb();

    const email = body.email.toLowerCase().trim();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as User | undefined;

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const ok = await verifyPassword(body.password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = signToken({ userId: user.id, role: user.role });

    let restaurant: Restaurant | null = null;
    if (user.role === 'restaurant') {
      restaurant =
        (db.prepare('SELECT * FROM restaurants WHERE owner_id = ?').get(user.id) as
          | Restaurant
          | undefined) ?? null;
    }

    return res.json({ token, user: toPublicUser(user), restaurant });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.userId) as
    | User
    | undefined;

  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  let restaurant: Restaurant | null = null;
  if (user.role === 'restaurant') {
    restaurant =
      (db.prepare('SELECT * FROM restaurants WHERE owner_id = ?').get(user.id) as
        | Restaurant
        | undefined) ?? null;
  }

  return res.json({ user: toPublicUser(user), restaurant });
});

export default router;
