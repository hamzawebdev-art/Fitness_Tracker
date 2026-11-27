process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const User = require('../models/User');

let mongod;
beforeAll(async () => {
  // Use TEST_MONGO_URI if given, otherwise spin up an in-memory MongoDB
  if (process.env.TEST_MONGO_URI) {
    await mongoose.connect(process.env.TEST_MONGO_URI);
    await mongoose.connection.dropDatabase();
  } else {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  }
});
afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

const reg = (o = {}) =>
  request(app).post('/api/auth/register').field({
    name: 'Ali', username: 'ali', email: 'ali@test.com', password: 'secret1', consent: 'true', ...o,
  });

describe('Auth', () => {
  let token;
  test('register works and returns token, role is user', async () => {
    const r = await reg();
    expect(r.status).toBe(201);
    expect(r.body.user.role).toBe('user');
    expect(r.body.user.password).toBeUndefined();
    token = r.body.token;
  });
  test('role cannot be injected via register', async () => {
    const r = await reg({ username: 'hack', email: 'h@test.com', role: 'admin' });
    expect(r.body.user.role).toBe('user');
  });
  test('duplicate username rejected', async () => {
    const r = await reg({ email: 'other@test.com' });
    expect(r.status).toBe(400);
  });
  test('consent required', async () => {
    const r = await reg({ username: 'x1', email: 'x1@test.com', consent: 'false' });
    expect(r.status).toBe(400);
  });
  test('password stored hashed', async () => {
    const u = await User.findOne({ username: 'ali' }).select('+password');
    expect(u.password).not.toBe('secret1');
    expect(u.password.startsWith('$2')).toBe(true);
  });
  test('login with username and email', async () => {
    expect((await request(app).post('/api/auth/login').send({ identifier: 'ali', password: 'secret1' })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ identifier: 'ali@test.com', password: 'secret1' })).status).toBe(200);
  });
  test('wrong password rejected', async () => {
    expect((await request(app).post('/api/auth/login').send({ identifier: 'ali', password: 'nope' })).status).toBe(401);
  });
  test('/me needs token', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(200);
  });
  test('blocked user cannot login', async () => {
    await User.updateOne({ username: 'hack' }, { isBlocked: true });
    const r = await request(app).post('/api/auth/login').send({ identifier: 'hack', password: 'secret1' });
    expect(r.status).toBe(403);
  });
});

describe('Profile', () => {
  test('update profile + change password', async () => {
    const t = (await request(app).post('/api/auth/login').send({ identifier: 'ali', password: 'secret1' })).body.token;
    const up = await request(app).put('/api/users/profile').set('Authorization', `Bearer ${t}`).field({ name: 'Ali Khan', weight: '70' });
    expect(up.status).toBe(200);
    expect(up.body.user.name).toBe('Ali Khan');
    const pw = await request(app).put('/api/users/password').set('Authorization', `Bearer ${t}`).send({ currentPassword: 'secret1', newPassword: 'secret2' });
    expect(pw.status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ identifier: 'ali', password: 'secret2' })).status).toBe(200);
  });
});

describe('Workouts (CRUD, filters, ownership)', () => {
  let t1, t2, id;
  beforeAll(async () => {
    t1 = (await request(app).post('/api/auth/login').send({ identifier: 'ali', password: 'secret2' })).body.token;
    t2 = (await reg({ username: 'sara', email: 'sara@test.com' })).body.token;
  });
  const auth = (t) => ({ Authorization: `Bearer ${t}` });

  test('create workout with exercises, category, tags', async () => {
    const r = await request(app).post('/api/workouts').set(auth(t1)).send({
      title: 'Chest Day', category: 'strength', tags: 'push, Gym',
      exercises: [{ name: 'Bench Press', sets: 4, reps: 8, weight: 60, notes: 'slow' }],
    });
    expect(r.status).toBe(201);
    expect(r.body.tags).toEqual(['push', 'gym']);
    id = r.body._id;
  });
  test('workout without exercises rejected', async () => {
    const r = await request(app).post('/api/workouts').set(auth(t1)).send({ title: 'Empty', exercises: [] });
    expect(r.status).toBe(400);
  });
  test('list + search + filter', async () => {
    await request(app).post('/api/workouts').set(auth(t1)).send({ title: 'Run', category: 'cardio', exercises: [{ name: 'Treadmill' }] });
    expect((await request(app).get('/api/workouts').set(auth(t1))).body.total).toBe(2);
    expect((await request(app).get('/api/workouts?category=cardio').set(auth(t1))).body.total).toBe(1);
    expect((await request(app).get('/api/workouts?search=bench').set(auth(t1))).body.total).toBe(1);
    expect((await request(app).get('/api/workouts?tag=push').set(auth(t1))).body.total).toBe(1);
  });
  test("other user cannot see/edit/delete someone else's workout", async () => {
    expect((await request(app).get(`/api/workouts/${id}`).set(auth(t2))).status).toBe(404);
    expect((await request(app).put(`/api/workouts/${id}`).set(auth(t2)).send({ title: 'x' })).status).toBe(404);
    expect((await request(app).delete(`/api/workouts/${id}`).set(auth(t2))).status).toBe(404);
    expect((await request(app).get('/api/workouts').set(auth(t2))).body.total).toBe(0);
  });
  test('update, complete toggle, delete', async () => {
    const u = await request(app).put(`/api/workouts/${id}`).set(auth(t1)).send({ title: 'Chest Day v2' });
    expect(u.body.title).toBe('Chest Day v2');
    const c = await request(app).patch(`/api/workouts/${id}/complete`).set(auth(t1));
    expect(c.body.completed).toBe(true);
    expect((await request(app).delete(`/api/workouts/${id}`).set(auth(t1))).status).toBe(200);
  });
  test('workouts need login', async () => {
    expect((await request(app).get('/api/workouts')).status).toBe(401);
  });
});
