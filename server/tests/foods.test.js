process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User');

let admin, member, id;
const H = (t) => ({ Authorization: `Bearer ${t}` });
beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI); else { const { MongoMemoryServer } = require('mongodb-memory-server'); const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri()); }
  const reg = async (u) => (await request(app).post('/api/auth/register').field({ name: u, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' })).body.token;
  member = await reg('fdmember'); admin = await reg('fdadmin');
  await User.updateOne({ username: 'fdadmin' }, { role: 'admin' });
});
afterAll(async () => { await mongoose.disconnect(); });

test('members get the built-in food library (filled once on first use)', async () => {
  expect((await request(app).get('/api/foods')).status).toBe(401);
  const r = await request(app).get('/api/foods').set(H(member));
  expect(r.status).toBe(200); expect(r.body.total).toBeGreaterThanOrEqual(70);
  expect(r.body.items[0]).toHaveProperty('cat');
});
test('only admins can add; members get 403', async () => {
  expect((await request(app).post('/api/admin/foods').set(H(member)).send({ name: 'Test', unit: 'pc' })).status).toBe(403);
});
test('admin adds a food with category + quantity; members then see it', async () => {
  const r = await request(app).post('/api/admin/foods').set(H(admin)).send({ name: 'Chicken Tikka', category: 'Meat & protein', quantity: 100, unit: 'g', calories: 150, protein: 25, carbs: 2, fat: 4 });
  expect(r.status).toBe(201); id = r.body._id;
  const l = await request(app).get('/api/foods').set(H(member));
  const f = l.body.items.find((x) => x.name === 'Chicken Tikka');
  expect(f.cat).toBe('Meat & protein'); expect(f.quantity).toBe(100); expect(f.calories).toBe(150);
});
test('validation: duplicate, bad category, negative numbers, missing name', async () => {
  const b = { name: 'chicken tikka', category: 'Meat & protein', unit: 'g' };
  expect((await request(app).post('/api/admin/foods').set(H(admin)).send(b)).status).toBe(409);
  expect((await request(app).post('/api/admin/foods').set(H(admin)).send({ ...b, name: 'X food', category: 'Nope' })).status).toBe(400);
  expect((await request(app).post('/api/admin/foods').set(H(admin)).send({ ...b, name: 'Y food', calories: -5 })).status).toBe(400);
  expect((await request(app).post('/api/admin/foods').set(H(admin)).send({ category: 'Drinks', unit: 'cup' })).status).toBe(400);
});
test('admin edits and deletes; deleted foods stay deleted', async () => {
  const e = await request(app).patch(`/api/admin/foods/${id}`).set(H(admin)).send({ calories: 160, category: 'Snacks & sweets' });
  expect(e.status).toBe(200); expect(e.body.calories).toBe(160); expect(e.body.cat).toBe('Snacks & sweets'); expect(e.body.name).toBe('Chicken Tikka');
  expect((await request(app).delete(`/api/admin/foods/${id}`).set(H(admin))).status).toBe(200);
  const l = await request(app).get('/api/foods').set(H(member));
  expect(l.body.items.some((x) => x.name === 'Chicken Tikka')).toBe(false);
  expect(l.body.total).toBeGreaterThanOrEqual(70);
  expect((await request(app).delete(`/api/admin/foods/${id}`).set(H(admin))).status).toBe(404);
});
