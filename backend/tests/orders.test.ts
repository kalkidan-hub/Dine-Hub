import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb } from '../src/db';
import { registerRestaurant, registerCustomer, createMenuItem } from './helpers';

const app = createApp();

describe('Orders', () => {
  let customerToken: string;
  let ownerToken: string;
  let restaurantId: number;
  let dineInCode: string;
  let burger: { id: number; price: number };
  let fries: { id: number; price: number };

  beforeEach(async () => {
    resetDb();
    const owner = await registerRestaurant(app);
    ownerToken = owner.token;
    restaurantId = owner.restaurantId;
    dineInCode = owner.dineInCode;

    const customer = await registerCustomer(app);
    customerToken = customer.token;

    burger = await createMenuItem(app, ownerToken, { name: 'Burger', price: 1299 });
    fries = await createMenuItem(app, ownerToken, { name: 'Fries', price: 399 });
  });

  describe('POST /api/orders', () => {
    it('creates a delivery order with server-computed total', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [
            { menu_item_id: burger.id, quantity: 2 },
            { menu_item_id: fries.id, quantity: 1 },
          ],
          fulfillment_type: 'delivery',
          delivery_address: '456 Oak Ave',
          notes: 'No onions',
        });

      expect(res.status).toBe(201);
      expect(res.body.order.total_cents).toBe(1299 * 2 + 399);
      expect(res.body.order.fulfillment_type).toBe('delivery');
      expect(res.body.order.delivery_address).toBe('456 Oak Ave');
      expect(res.body.order.status).toBe('pending');
      expect(res.body.order.items).toHaveLength(2);
    });

    it('creates a dine-in order with table number when presence code is correct', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'dine_in',
          table_number: '7',
          presence_code: dineInCode,
        });

      expect(res.status).toBe(201);
      expect(res.body.order.table_number).toBe('7');
      expect(res.body.order.check_in_code).toBeNull();
    });

    it('accepts lowercase / un-hyphenated presence code', async () => {
      const sloppy = dineInCode.toLowerCase().replace(/-/g, '');
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'dine_in',
          table_number: '7',
          presence_code: sloppy,
        });

      expect(res.status).toBe(201);
    });

    it('generates a check-in code for dine-in without table', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'dine_in',
          use_check_in_code: true,
          presence_code: dineInCode,
        });

      expect(res.status).toBe(201);
      expect(res.body.order.check_in_code).toMatch(/^[A-Z0-9]{4}$/);
      expect(res.body.order.table_number).toBeNull();
    });

    it('rejects dine-in with wrong presence code', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'dine_in',
          table_number: '7',
          presence_code: 'WRNG-CODE',
        });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/invalid dine-in code/i);
    });

    it('rejects dine-in without any presence code', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'dine_in',
          table_number: '7',
        });

      expect(res.status).toBe(400);
    });

    it('invalidates old code after regeneration', async () => {
      const oldCode = dineInCode;

      // Restaurant rotates the code
      await request(app)
        .post('/api/restaurants/dine-in-code')
        .set('Authorization', `Bearer ${ownerToken}`);

      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'dine_in',
          table_number: '7',
          presence_code: oldCode,
        });

      expect(res.status).toBe(403);
    });

    it('rejects delivery without address', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'delivery',
        });

      expect(res.status).toBe(400);
    });

    it('rejects dine-in without table or check-in flag', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'dine_in',
          presence_code: dineInCode,
        });

      expect(res.status).toBe(400);
    });

    it("rejects ordering another restaurant's items", async () => {
      const other = await registerRestaurant(app, 'other@resto.com');
      const otherItem = await createMenuItem(app, other.token, { name: 'Pizza' });

      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: otherItem.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'x',
        });

      expect(res.status).toBe(400);
    });

    it('rejects unavailable items', async () => {
      const hidden = await createMenuItem(app, ownerToken, {
        name: 'Sold Out',
        is_available: false,
      });

      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: hidden.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'x',
        });

      expect(res.status).toBe(400);
    });

    it('blocks restaurants from creating orders', async () => {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'x',
        });

      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/orders', () => {
    it('customer sees only own orders', async () => {
      await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'x',
        });

      const other = await registerCustomer(app, 'other@customer.com');
      await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${other.token}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'y',
        });

      const res = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.orders).toHaveLength(1);
      expect(res.body.orders[0].delivery_address).toBe('x');
    });

    it('restaurant sees orders for their restaurant', async () => {
      await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'x',
        });

      const res = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.orders).toHaveLength(1);
    });
  });

  describe('PATCH /api/orders/:id', () => {
    async function makeOrder() {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'old address',
        });
      return res.body.order.id as number;
    }

    it('updates notes on pending order', async () => {
      const orderId = await makeOrder();

      const res = await request(app)
        .patch(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ notes: 'Ring doorbell twice' });

      expect(res.status).toBe(200);
      expect(res.body.order.notes).toBe('Ring doorbell twice');
    });

    it('blocks edit once confirmed', async () => {
      const orderId = await makeOrder();

      await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'confirmed' });

      const res = await request(app)
        .patch(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ notes: 'too late' });

      expect(res.status).toBe(409);
    });

    it("cannot edit another customer's order", async () => {
      const orderId = await makeOrder();
      const other = await registerCustomer(app, 'sneaky@test.com');

      const res = await request(app)
        .patch(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${other.token}`)
        .send({ notes: 'hack' });

      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/orders/:id/status', () => {
    async function makeOrder() {
      const res = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'x',
        });
      return res.body.order.id as number;
    }

    it('restaurant can advance status', async () => {
      const orderId = await makeOrder();

      const res = await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'confirmed' });

      expect(res.status).toBe(200);
      expect(res.body.order.status).toBe('confirmed');
    });

    it('customer can cancel pending order', async () => {
      const orderId = await makeOrder();

      const res = await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ status: 'cancelled' });

      expect(res.status).toBe(200);
      expect(res.body.order.status).toBe('cancelled');
    });

    it('customer cannot set arbitrary status', async () => {
      const orderId = await makeOrder();

      const res = await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ status: 'completed' });

      expect(res.status).toBe(403);
    });

    it('customer cannot cancel confirmed order', async () => {
      const orderId = await makeOrder();

      await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'confirmed' });

      const res = await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ status: 'cancelled' });

      expect(res.status).toBe(409);
    });

    it("restaurant cannot manage another restaurant's order", async () => {
      const orderId = await makeOrder();
      const other = await registerRestaurant(app, 'competitor@test.com');

      const res = await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${other.token}`)
        .send({ status: 'confirmed' });

      expect(res.status).toBe(403);
    });
  });

  describe('DELETE /api/orders/:id', () => {
    it('deletes a pending order', async () => {
      const create = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'x',
        });
      const orderId = create.body.order.id;

      const res = await request(app)
        .delete(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.status).toBe(204);
    });

    it('cannot delete a confirmed order', async () => {
      const create = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({
          restaurant_id: restaurantId,
          items: [{ menu_item_id: burger.id, quantity: 1 }],
          fulfillment_type: 'delivery',
          delivery_address: 'x',
        });
      const orderId = create.body.order.id;

      await request(app)
        .patch(`/api/orders/${orderId}/status`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ status: 'confirmed' });

      const res = await request(app)
        .delete(`/api/orders/${orderId}`)
        .set('Authorization', `Bearer ${customerToken}`);

      expect(res.status).toBe(409);
    });
  });
});
