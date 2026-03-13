import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb } from '../src/db';
import { registerRestaurant, registerCustomer } from './helpers';

const app = createApp();

describe('Menu CRUD', () => {
  let ownerToken: string;

  beforeEach(async () => {
    resetDb();
    const owner = await registerRestaurant(app);
    ownerToken = owner.token;
  });

  describe('POST /api/menu', () => {
    it('creates a menu item', async () => {
      const res = await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          name: 'Caesar Salad',
          description: 'Crisp romaine',
          price: 899,
          category: 'Salads',
          is_available: true,
        });

      expect(res.status).toBe(201);
      expect(res.body.item.name).toBe('Caesar Salad');
      expect(res.body.item.price).toBe(899);
      expect(res.body.item.is_available).toBe(1);
    });

    it('rejects without auth', async () => {
      const res = await request(app).post('/api/menu').send({
        name: 'X',
        price: 100,
        category: 'Y',
      });
      expect(res.status).toBe(401);
    });

    it('rejects customer role', async () => {
      const customer = await registerCustomer(app);
      const res = await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${customer.token}`)
        .send({ name: 'X', price: 100, category: 'Y' });
      expect(res.status).toBe(403);
    });

    it('rejects negative price', async () => {
      const res = await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'X', price: -50, category: 'Y' });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/menu', () => {
    it('lists all items including unavailable', async () => {
      await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Available', price: 500, category: 'A', is_available: true });
      await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Hidden', price: 500, category: 'A', is_available: false });

      const res = await request(app)
        .get('/api/menu')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.items).toHaveLength(2);
    });
  });

  describe('PATCH /api/menu/:id', () => {
    it('updates an item', async () => {
      const create = await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Old', price: 500, category: 'A' });

      const res = await request(app)
        .patch(`/api/menu/${create.body.item.id}`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'New', price: 700 });

      expect(res.status).toBe(200);
      expect(res.body.item.name).toBe('New');
      expect(res.body.item.price).toBe(700);
    });

    it("cannot update another restaurant's item", async () => {
      const create = await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Mine', price: 500, category: 'A' });

      const other = await registerRestaurant(app, 'other@test.com');

      const res = await request(app)
        .patch(`/api/menu/${create.body.item.id}`)
        .set('Authorization', `Bearer ${other.token}`)
        .send({ name: 'Hacked' });

      expect(res.status).toBe(404);
    });

    it('returns 404 for non-existent item', async () => {
      const res = await request(app)
        .patch('/api/menu/99999')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'X' });
      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/menu/:id', () => {
    it('deletes an item', async () => {
      const create = await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'ToDelete', price: 500, category: 'A' });

      const res = await request(app)
        .delete(`/api/menu/${create.body.item.id}`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(204);

      const check = await request(app)
        .get(`/api/menu/${create.body.item.id}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(check.status).toBe(404);
    });

    it("cannot delete another restaurant's item", async () => {
      const create = await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Protected', price: 500, category: 'A' });

      const other = await registerRestaurant(app, 'other@test.com');

      const res = await request(app)
        .delete(`/api/menu/${create.body.item.id}`)
        .set('Authorization', `Bearer ${other.token}`);

      expect(res.status).toBe(404);
    });
  });

  describe('Public menu (GET /api/restaurants/:id)', () => {
    it('shows only available items to the public', async () => {
      const owner = await registerRestaurant(app, 'public@test.com');
      await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Visible', price: 500, category: 'A', is_available: true });
      await request(app)
        .post('/api/menu')
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ name: 'Hidden', price: 500, category: 'A', is_available: false });

      const res = await request(app).get(`/api/restaurants/${owner.restaurantId}`);

      expect(res.status).toBe(200);
      expect(res.body.menu).toHaveLength(1);
      expect(res.body.menu[0].name).toBe('Visible');
    });
  });
});
