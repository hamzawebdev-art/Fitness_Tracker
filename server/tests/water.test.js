process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');

let mongod, tok, tok2;
const reg = async (u) => (await request(app).post('/api/auth/register').field({ name: u, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' })).body.token;
const auth = (t) => ({ Authorization: `Bearer ${t}` });

beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) { await mongoose.connect(process.env.TEST_MONGO_URI); await mongoose.connection.dropDatabase(); }
  else { mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()); }
  tok = await reg('wata'); tok2 = await reg('watb');
});
afterAll(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop(); });

describe('water tracker', () => {
  test('requires login', async () => { expect((await request(app).get('/api/water')).status).toBe(401); });
  test('starts at 0 with a default goal', async () => {
    const r = await request(app).get('/api/water?date=2026-11-22').set(auth(tok));
    expect(r.body).toMatchObject({ glasses: 0, glassMl: 250, goalLitres: 2.5, goalGlasses: 10 });
    expect(r.body.week).toHaveLength(7);
  });
  test('+1 / -1 never goes below 0', async () => {
    const h = auth(tok);
    await request(app).put('/api/water').set(h).send({ date: '2026-11-22', delta: 1 });
    const r = await request(app).put('/api/water').set(h).send({ date: '2026-11-22', delta: 1 });
    expect(r.body.glasses).toBe(2); expect(r.body.drunkLitres).toBe(0.5);
    await request(app).put('/api/water').set(h).send({ date: '2026-11-22', delta: -1 });
    const z = await request(app).put('/api/water').set(h).send({ date: '2026-11-22', glasses: -5 });
    expect(z.body.glasses).toBe(0);
  });
  test('rejects bad input', async () => {
    expect((await request(app).put('/api/water').set(auth(tok)).send({ delta: 'x' })).status).toBe(400);
    expect((await request(app).put('/api/water').set(auth(tok)).send({ delta: 99 })).status).toBe(400);
  });
  test('users cannot see each other and goal follows the saved plan', async () => {
    await request(app).put('/api/water').set(auth(tok)).send({ date: '2026-11-21', delta: 3 });
    expect((await request(app).get('/api/water?date=2026-11-21').set(auth(tok2))).body.glasses).toBe(0);
    await request(app).put('/api/plan').set(auth(tok)).send({ gender: 'male', age: 25, height: 175, weight: 90, targetWeight: 80, activity: 'moderate', pace: 'steady', daysPerWeek: 4, experience: 'intermediate', place: 'gym' });
    const r = await request(app).get('/api/water?date=2026-11-21').set(auth(tok));
    expect(r.body.goalLitres).toBe(3.2); expect(r.body.goalGlasses).toBe(13); expect(r.body.glasses).toBe(3);
    expect(r.body.week[6].glasses).toBe(3);
  });
});
