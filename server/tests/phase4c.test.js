process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const Notification = require('../models/Notification');
const { runBackup } = require('../utils/backup');

let mongod, token, h;
beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) { await mongoose.connect(process.env.TEST_MONGO_URI); await mongoose.connection.dropDatabase(); }
  else { mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()); }
  const r = await request(app).post('/api/auth/register').field({ name: 'Cara Lift', username: 'cara', email: 'cara@t.com', password: 'secret1', consent: 'true' });
  token = r.body.token; h = { Authorization: `Bearer ${token}` };
});
afterAll(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop(); });

const mk = (title, weight) => request(app).post('/api/workouts').set(h).send({ title, exercises: [{ name: 'Squat', sets: 3, reps: 5, weight }] });

describe('units setting', () => {
  test('defaults to kg / cm', async () => {
    const r = await request(app).get('/api/auth/me').set(h);
    expect(r.body.user.settings.units).toEqual({ weight: 'kg', length: 'cm' });
  });
  test('can switch to lb / in', async () => {
    const r = await request(app).put('/api/users/settings').set(h).send({ units: { weight: 'lb', length: 'in' } });
    expect(r.status).toBe(200);
    expect(r.body.user.settings.units).toEqual({ weight: 'lb', length: 'in' });
  });
  test('rejects bad units', async () => {
    expect((await request(app).put('/api/users/settings').set(h).send({ units: { weight: 'stone' } })).status).toBe(400);
    expect((await request(app).put('/api/users/settings').set(h).send({ units: { length: 'ft' } })).status).toBe(400);
  });
  test('PDF report still works in lb', async () => {
    const r = await request(app).get('/api/export/report.pdf').set(h).buffer().parse((res, cb) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(r.status).toBe(200);
    expect(r.body.slice(0, 4).toString()).toBe('%PDF');
  });
});

describe('workout completed notification', () => {
  let id;
  test('creates a notification once when completed', async () => {
    id = (await mk('Leg day', 100)).body._id;
    await request(app).patch(`/api/workouts/${id}/complete`).set(h);
    const n = await Notification.find({ title: /Workout completed/ });
    expect(n.length).toBe(1);
    expect(n[0].message).toContain('Leg day');
  });
  test('un-completing creates nothing', async () => {
    await request(app).patch(`/api/workouts/${id}/complete`).set(h);
    expect(await Notification.countDocuments({ title: /Workout completed/ })).toBe(1);
  });
  test('respects goalAlerts = off', async () => {
    await request(app).put('/api/users/settings').set(h).send({ notifications: { goalAlerts: false } });
    const id2 = (await mk('Arms', 20)).body._id;
    await request(app).patch(`/api/workouts/${id2}/complete`).set(h);
    expect(await Notification.countDocuments({ title: /Workout completed/ })).toBe(1);
  });
});

describe('exercise history', () => {
  test('lists exercises and builds a series', async () => {
    const a = (await mk('Leg A', 80)).body._id; const b = (await mk('Leg B', 90)).body._id;
    await request(app).patch(`/api/workouts/${a}/complete`).set(h);
    await request(app).patch(`/api/workouts/${b}/complete`).set(h);
    const list = await request(app).get('/api/analytics/exercises').set(h);
    expect(list.status).toBe(200);
    const sq = list.body.exercises.find((e) => e.name === 'Squat');
    expect(sq.best).toBe(90);
    const r = await request(app).get('/api/analytics/exercises?name=squat').set(h);
    expect(r.body.summary.best).toBe(90);
    expect(r.body.series.length).toBeGreaterThanOrEqual(1);
  });
  test('needs login', async () => {
    expect((await request(app).get('/api/analytics/exercises')).status).toBe(401);
  });
});

describe('backup', () => {
  test('writes one json file per collection and prunes old folders', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-'));
    fs.mkdirSync(path.join(dir, '2020-01-01'));
    const r = await runBackup({ dir, keep: 1 });
    expect(fs.existsSync(path.join(r.dir, 'users.json'))).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(r.dir, 'users.json')))[0].email).toBe('cara@t.com');
    expect(fs.existsSync(path.join(dir, '2020-01-01'))).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
