import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { resetDb } from '../src/db';

const app = createApp();

describe('Auth', () => {
  beforeEach(() => {
    resetDb();
  });

  describe('POST /api/auth/register', () => {
    it('registers a customer', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'alice@example.com',
        password: 'supersecret',
        name: 'Alice',
        role: 'customer',
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user.email).toBe('alice@example.com');
      expect(res.body.user.role).toBe('customer');
      expect(res.body.user.password_hash).toBeUndefined();
      expect(res.body.restaurant).toBeNull();
    });

    it('registers a restaurant with profile', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'bob@diner.com',
          password: 'supersecret',
          name: 'Bob',
          role: 'restaurant',
          restaurant: {
            name: "Bob's Diner",
            address: '1 Food St',
          },
        });

      expect(res.status).toBe(201);
      expect(res.body.restaurant).toBeTruthy();
      expect(res.body.restaurant.name).toBe("Bob's Diner");
      expect(res.body.restaurant.owner_id).toBe(res.body.user.id);
    });

    it('rejects restaurant registration without restaurant details', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'bob@diner.com',
        password: 'supersecret',
        name: 'Bob',
        role: 'restaurant',
      });

      expect(res.status).toBe(400);
    });

    it('rejects duplicate email', async () => {
      await request(app).post('/api/auth/register').send({
        email: 'dup@example.com',
        password: 'supersecret',
        name: 'First',
        role: 'customer',
      });

      const res = await request(app).post('/api/auth/register').send({
        email: 'DUP@EXAMPLE.COM',
        password: 'supersecret',
        name: 'Second',
        role: 'customer',
      });

      expect(res.status).toBe(409);
    });

    it('rejects short password', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'x@example.com',
        password: 'short',
        name: 'X',
        role: 'customer',
      });

      expect(res.status).toBe(400);
    });

    it('rejects invalid email', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'not-an-email',
        password: 'supersecret',
        name: 'X',
        role: 'customer',
      });

      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send({
        email: 'login@test.com',
        password: 'correctpass',
        name: 'Login User',
        role: 'customer',
      });
    });

    it('logs in with correct credentials', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'login@test.com',
        password: 'correctpass',
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user.email).toBe('login@test.com');
    });

    it('rejects wrong password', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'login@test.com',
        password: 'wrongpass',
      });

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Invalid credentials');
    });

    it('rejects unknown email', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'nobody@test.com',
        password: 'correctpass',
      });

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns current user with valid token', async () => {
      const reg = await request(app).post('/api/auth/register').send({
        email: 'me@test.com',
        password: 'password123',
        name: 'Me',
        role: 'customer',
      });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${reg.body.token}`);

      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('me@test.com');
    });

    it('rejects without token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });

    it('rejects invalid token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer garbage.token.here');
      expect(res.status).toBe(401);
    });
  });
});
