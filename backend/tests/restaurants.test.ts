import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb } from '../src/db';
import { registerRestaurant, registerCustomer } from './helpers';

const app = createApp();

describe('Dine-in presence code', () => {
  beforeEach(() => {
    resetDb();
  });

  describe('POST /api/restaurants/dine-in-code', () => {
    it('generates a code in XXXX-XXXX format', async () => {
      const owner = await registerRestaurant(app);
      // registerRestaurant already generates once; verify format
      expect(owner.dineInCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    });

    it('rotates to a new code on each call', async () => {
      const owner = await registerRestaurant(app);
      const first = owner.dineInCode;

      const res = await request(app)
        .post('/api/restaurants/dine-in-code')
        .set('Authorization', `Bearer ${owner.token}`);

      expect(res.status).toBe(200);
      expect(res.body.restaurant.dine_in_code).not.toBe(first);
      expect(res.body.restaurant.dine_in_code_updated).toBeTruthy();
    });

    it('requires restaurant role', async () => {
      const customer = await registerCustomer(app);
      const res = await request(app)
        .post('/api/restaurants/dine-in-code')
        .set('Authorization', `Bearer ${customer.token}`);
      expect(res.status).toBe(403);
    });

    it('requires authentication', async () => {
      const res = await request(app).post('/api/restaurants/dine-in-code');
      expect(res.status).toBe(401);
    });
  });

  describe('public endpoints do not leak the code', () => {
    it('GET /api/restaurants strips dine_in_code', async () => {
      await registerRestaurant(app);
      const res = await request(app).get('/api/restaurants');

      expect(res.status).toBe(200);
      expect(res.body.restaurants.length).toBeGreaterThan(0);
      for (const r of res.body.restaurants) {
        expect(r).not.toHaveProperty('dine_in_code');
        expect(r).not.toHaveProperty('dine_in_code_updated');
      }
    });

    it('GET /api/restaurants/:id strips dine_in_code', async () => {
      const owner = await registerRestaurant(app);
      const res = await request(app).get(`/api/restaurants/${owner.restaurantId}`);

      expect(res.status).toBe(200);
      expect(res.body.restaurant).not.toHaveProperty('dine_in_code');
      expect(res.body.restaurant).not.toHaveProperty('dine_in_code_updated');
    });
  });

  describe('owner endpoints include the code', () => {
    it('GET /api/menu includes dine_in_code for the owner', async () => {
      const owner = await registerRestaurant(app);
      const res = await request(app)
        .get('/api/menu')
        .set('Authorization', `Bearer ${owner.token}`);

      expect(res.status).toBe(200);
      expect(res.body.restaurant.dine_in_code).toBe(owner.dineInCode);
    });
  });
});
