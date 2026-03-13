import request from 'supertest';
import type { Express } from 'express';

export async function registerCustomer(
  app: Express,
  email = 'customer@test.com'
): Promise<{ token: string; userId: number }> {
  const res = await request(app).post('/api/auth/register').send({
    email,
    password: 'password123',
    name: 'Test Customer',
    role: 'customer',
  });
  return { token: res.body.token, userId: res.body.user.id };
}

export async function registerRestaurant(
  app: Express,
  email = 'owner@test.com'
): Promise<{
  token: string;
  userId: number;
  restaurantId: number;
  dineInCode: string;
}> {
  const res = await request(app)
    .post('/api/auth/register')
    .send({
      email,
      password: 'password123',
      name: 'Test Owner',
      role: 'restaurant',
      restaurant: {
        name: 'Test Diner',
        description: 'Best food in town',
        address: '123 Main St',
        phone: '555-0100',
      },
    });

  // Generate a dine-in code so order tests can place dine-in orders.
  const codeRes = await request(app)
    .post('/api/restaurants/dine-in-code')
    .set('Authorization', `Bearer ${res.body.token}`);

  return {
    token: res.body.token,
    userId: res.body.user.id,
    restaurantId: res.body.restaurant.id,
    dineInCode: codeRes.body.restaurant.dine_in_code,
  };
}

export async function createMenuItem(
  app: Express,
  token: string,
  overrides: Partial<{
    name: string;
    price: number;
    category: string;
    is_available: boolean;
  }> = {}
): Promise<{ id: number; price: number }> {
  const res = await request(app)
    .post('/api/menu')
    .set('Authorization', `Bearer ${token}`)
    .send({
      name: 'Burger',
      description: 'Classic beef burger',
      price: 1299,
      category: 'Mains',
      is_available: true,
      ...overrides,
    });
  return { id: res.body.item.id, price: res.body.item.price };
}
