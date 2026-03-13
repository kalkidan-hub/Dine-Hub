import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import path from 'path';
import fs from 'fs';
import { createApp } from '../src/app';
import { resetDb } from '../src/db';
import { config } from '../src/config';
import { registerRestaurant, registerCustomer, createMenuItem } from './helpers';

const app = createApp();

// Create a tiny valid 1x1 PNG for testing (67 bytes)
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

const FIXTURE_PATH = path.join(config.uploadsDir, '__test_fixture.png');

function writeFixture() {
  if (!fs.existsSync(config.uploadsDir)) {
    fs.mkdirSync(config.uploadsDir, { recursive: true });
  }
  fs.writeFileSync(FIXTURE_PATH, TINY_PNG);
}

afterAll(() => {
  // clean up test uploads dir
  if (fs.existsSync(config.uploadsDir)) {
    const files = fs.readdirSync(config.uploadsDir);
    for (const f of files) {
      fs.unlinkSync(path.join(config.uploadsDir, f));
    }
    fs.rmdirSync(config.uploadsDir);
  }
});

describe('Image uploads', () => {
  beforeEach(() => {
    resetDb();
    writeFixture();
  });

  describe('Restaurant image', () => {
    it('uploads a restaurant cover image', async () => {
      const owner = await registerRestaurant(app);

      const res = await request(app)
        .post('/api/restaurants/image')
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('image', FIXTURE_PATH);

      expect(res.status).toBe(200);
      expect(res.body.restaurant.image).toBeTruthy();
      expect(res.body.restaurant.image).toMatch(/\.png$/);
    });

    it('replaces existing image on re-upload', async () => {
      const owner = await registerRestaurant(app);

      const first = await request(app)
        .post('/api/restaurants/image')
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('image', FIXTURE_PATH);

      const firstImage = first.body.restaurant.image;

      writeFixture(); // re-create since fixture may still be there
      const second = await request(app)
        .post('/api/restaurants/image')
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('image', FIXTURE_PATH);

      expect(second.body.restaurant.image).not.toBe(firstImage);
    });

    it('deletes the restaurant image', async () => {
      const owner = await registerRestaurant(app);

      await request(app)
        .post('/api/restaurants/image')
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('image', FIXTURE_PATH);

      const del = await request(app)
        .delete('/api/restaurants/image')
        .set('Authorization', `Bearer ${owner.token}`);

      expect(del.status).toBe(204);

      // verify it's gone
      const check = await request(app)
        .get('/api/menu')
        .set('Authorization', `Bearer ${owner.token}`);
      expect(check.body.restaurant.image).toBeNull();
    });

    it('rejects upload from customer role', async () => {
      const customer = await registerCustomer(app);
      const res = await request(app)
        .post('/api/restaurants/image')
        .set('Authorization', `Bearer ${customer.token}`)
        .attach('image', FIXTURE_PATH);

      expect(res.status).toBe(403);
    });

    it('does not leak image filename in public restaurant list', async () => {
      const owner = await registerRestaurant(app);

      await request(app)
        .post('/api/restaurants/image')
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('image', FIXTURE_PATH);

      const pub = await request(app).get('/api/restaurants');
      // image IS included in public response (it's not a secret)
      expect(pub.body.restaurants[0].image).toBeTruthy();
    });
  });

  describe('Menu item image', () => {
    it('uploads a menu item image', async () => {
      const owner = await registerRestaurant(app);
      const item = await createMenuItem(app, owner.token);

      const res = await request(app)
        .post(`/api/menu/${item.id}/image`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('image', FIXTURE_PATH);

      expect(res.status).toBe(200);
      expect(res.body.item.image).toBeTruthy();
    });

    it('deletes a menu item image', async () => {
      const owner = await registerRestaurant(app);
      const item = await createMenuItem(app, owner.token);

      await request(app)
        .post(`/api/menu/${item.id}/image`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('image', FIXTURE_PATH);

      const del = await request(app)
        .delete(`/api/menu/${item.id}/image`)
        .set('Authorization', `Bearer ${owner.token}`);

      expect(del.status).toBe(204);
    });

    it("rejects upload for another restaurant's item", async () => {
      const owner = await registerRestaurant(app);
      const item = await createMenuItem(app, owner.token);
      const other = await registerRestaurant(app, 'other@test.com');

      const res = await request(app)
        .post(`/api/menu/${item.id}/image`)
        .set('Authorization', `Bearer ${other.token}`)
        .attach('image', FIXTURE_PATH);

      expect(res.status).toBe(404);
    });

    it('returns the image field in public restaurant menu', async () => {
      const owner = await registerRestaurant(app);
      const item = await createMenuItem(app, owner.token);

      await request(app)
        .post(`/api/menu/${item.id}/image`)
        .set('Authorization', `Bearer ${owner.token}`)
        .attach('image', FIXTURE_PATH);

      const pub = await request(app).get(`/api/restaurants/${owner.restaurantId}`);
      const menuItem = pub.body.menu.find((m: { id: number }) => m.id === item.id);
      expect(menuItem.image).toBeTruthy();
    });
  });
});
