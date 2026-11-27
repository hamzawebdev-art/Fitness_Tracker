process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');

let mongod, t1, t2;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) {
    await mongoose.connect(process.env.TEST_MONGO_URI);
    await mongoose.connection.dropDatabase();
  } else {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  }
  const mk = (u) => request(app).post('/api/auth/register').field({ name: u, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' });
  t1 = (await mk('bob')).body.token;
  t2 = (await mk('amy')).body.token;
});
afterAll(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop(); });

describe('Meals', () => {
  let id;
  test('create meal -> totals calculated, items required', async () => {
    const r = await request(app).post('/api/meals').set(auth(t1)).send({
      date: today, mealType: 'breakfast',
      items: [
        { name: 'Egg', quantity: 2, unit: 'pc', calories: 140, protein: 12, carbs: 1, fat: 10 },
        { name: 'Toast', quantity: 1, calories: 80, protein: 3, carbs: 15, fat: 1 },
      ],
    });
    expect(r.status).toBe(201);
    expect(r.body.totals).toEqual({ calories: 220, protein: 15, carbs: 16, fat: 11 });
    id = r.body._id;
    const bad = await request(app).post('/api/meals').set(auth(t1)).send({ date: today, mealType: 'lunch', items: [] });
    expect(bad.status).toBe(400);
    const badType = await request(app).post('/api/meals').set(auth(t1)).send({ date: today, mealType: 'brunch', items: [{ name: 'x' }] });
    expect(badType.status).toBe(400);
  });
  test('day summary: totals, per-type and goal', async () => {
    await request(app).post('/api/meals').set(auth(t1)).send({ date: today, mealType: 'lunch', items: [{ name: 'Rice', calories: 300, protein: 6, carbs: 60, fat: 1 }] });
    const r = await request(app).get(`/api/meals/summary?date=${today}`).set(auth(t1));
    expect(r.body.totals.calories).toBe(520);
    expect(r.body.byType.breakfast.calories).toBe(220);
    expect(r.body.byType.lunch.calories).toBe(300);
    expect(r.body.goal).toBe(2200);
    expect(r.body.meals).toHaveLength(2);
  });
  test('history search + filters', async () => {
    await request(app).post('/api/meals').set(auth(t1)).send({ date: daysAgo(3), mealType: 'dinner', items: [{ name: 'Chicken Biryani', calories: 600 }] });
    const q = async (qs) => (await request(app).get(`/api/meals?${qs}`).set(auth(t1))).body.total;
    expect(await q('')).toBe(3);
    expect(await q('search=biryani')).toBe(1);
    expect(await q('mealType=lunch')).toBe(1);
    expect(await q(`from=${daysAgo(1)}`)).toBe(2);
    expect(await q(`to=${daysAgo(1)}`)).toBe(1);
  });
  test('update recalculates totals; delete', async () => {
    const u = await request(app).put(`/api/meals/${id}`).set(auth(t1)).send({ items: [{ name: 'Egg', calories: 70 }] });
    expect(u.body.totals.calories).toBe(70);
    expect((await request(app).delete(`/api/meals/${id}`).set(auth(t1))).status).toBe(200);
    expect((await request(app).get(`/api/meals/${id}`).set(auth(t1))).status).toBe(404);
  });
  test('other user cannot access my meals', async () => {
    const list = await request(app).get('/api/meals').set(auth(t2));
    expect(list.body.total).toBe(0);
    const mine = (await request(app).get('/api/meals').set(auth(t1))).body.items[0];
    expect((await request(app).get(`/api/meals/${mine._id}`).set(auth(t2))).status).toBe(404);
    expect((await request(app).delete(`/api/meals/${mine._id}`).set(auth(t2))).status).toBe(404);
  });
  test('needs login', async () => {
    expect((await request(app).get('/api/meals/summary')).status).toBe(401);
  });
});

describe('Progress', () => {
  let id;
  test('create with weight, measurements, performance', async () => {
    const r = await request(app).post('/api/progress').set(auth(t1)).send({
      date: daysAgo(14), weight: 80, bodyFat: 20, measurements: { waist: 90, chest: 100 },
      performance: [{ name: '5K run', value: 28.5, unit: 'min' }],
    });
    expect(r.status).toBe(201);
    expect(r.body.measurements.waist).toBe(90);
    id = r.body._id;
  });
  test('empty entry and out-of-range weight rejected', async () => {
    expect((await request(app).post('/api/progress').set(auth(t1)).send({ date: today })).status).toBe(400);
    expect((await request(app).post('/api/progress').set(auth(t1)).send({ date: today, weight: 5 })).status).toBe(400);
  });
  test('series sorted oldest -> newest, update, delete, isolation', async () => {
    await request(app).post('/api/progress').set(auth(t1)).send({ date: daysAgo(7), weight: 78.5 });
    await request(app).post('/api/progress').set(auth(t1)).send({ date: today, weight: 77 });
    const s = (await request(app).get('/api/progress/series').set(auth(t1))).body;
    expect(s.map((x) => x.weight)).toEqual([80, 78.5, 77]);
    const u = await request(app).put(`/api/progress/${id}`).set(auth(t1)).send({ date: daysAgo(14), weight: 81 });
    expect(u.body.weight).toBe(81);
    expect(u.body.measurements?.waist).toBeUndefined();
    expect((await request(app).get('/api/progress/series').set(auth(t2))).body).toHaveLength(0);
    expect((await request(app).delete(`/api/progress/${id}`).set(auth(t2))).status).toBe(404);
    expect((await request(app).delete(`/api/progress/${id}`).set(auth(t1))).status).toBe(200);
  });
});

describe('Goals + Dashboard', () => {
  test('update goals, validation, shown in /me', async () => {
    const r = await request(app).put('/api/users/goals').set(auth(t1)).send({ dailyCalories: 2000, targetWeight: 72, weeklyWorkouts: 4 });
    expect(r.status).toBe(200);
    expect(r.body.user.goals).toEqual({ dailyCalories: 2000, targetWeight: 72, weeklyWorkouts: 4 });
    expect((await request(app).put('/api/users/goals').set(auth(t1)).send({ dailyCalories: 50 })).status).toBe(400);
    const me = await request(app).get('/api/auth/me').set(auth(t1));
    expect(me.body.user.goals.dailyCalories).toBe(2000);
    const clear = await request(app).put('/api/users/goals').set(auth(t1)).send({ targetWeight: '' });
    expect(clear.body.user.goals.targetWeight).toBeNull();
    await request(app).put('/api/users/goals').set(auth(t1)).send({ targetWeight: 72 });
  });
  test('dashboard aggregates workouts, nutrition, weight, streak', async () => {
    const w = (await request(app).post('/api/workouts').set(auth(t1)).send({ title: 'Legs', exercises: [{ name: 'Squat', sets: 3, reps: 5, weight: 100 }] })).body;
    await request(app).post('/api/workouts').set(auth(t1)).send({ title: 'Arms', exercises: [{ name: 'Curl' }] });
    await request(app).patch(`/api/workouts/${w._id}/complete`).set(auth(t1));
    const d = (await request(app).get(`/api/dashboard?date=${today}&tz=0`).set(auth(t1))).body;
    expect(d.workouts).toMatchObject({ total: 2, completed: 1, pending: 1, last7: 1, weeklyGoal: 4 });
    expect(d.workouts.recent).toHaveLength(2);
    expect(d.nutrition.goal).toBe(2000);
    expect(d.nutrition.today.calories).toBe(300);
    expect(d.progress).toMatchObject({ latestWeight: 77, firstWeight: 78.5, targetWeight: 72 });
    expect(d.weekly).toHaveLength(7);
    expect(d.weekly[6]).toMatchObject({ date: today, workouts: 1, calories: 300 });
    expect(d.streak).toBe(1);
  });
  test('dashboard for new user is empty but valid', async () => {
    const d = (await request(app).get(`/api/dashboard?date=${today}`).set(auth(t2))).body;
    expect(d.workouts.total).toBe(0);
    expect(d.progress.latestWeight).toBeNull();
    expect(d.streak).toBe(0);
    expect((await request(app).get('/api/dashboard')).status).toBe(401);
  });
});
