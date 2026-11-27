process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const Workout = require('../models/Workout');
const { weekStartOf } = require('../utils/weeklyReset');

const URI = process.env.TEST_MONGO_URI;
let token, uid;
beforeAll(async () => {
  if (URI) await mongoose.connect(URI); else { const { MongoMemoryServer } = require('mongodb-memory-server'); const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri()); }
  const u = `wk${Date.now()}`;
  const r = await request(app).post('/api/auth/register').field({ name: u, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' });
  token = r.body.token;
  uid = (await require('../models/User').findOne({ username: u }))._id;
});
afterAll(async () => { await mongoose.disconnect(); });

const mk = (over) => Workout.create({ user: uid, title: 'Legs', category: 'strength', exercises: [{ name: 'Squat', sets: 3, reps: 8, weight: 50 }], ...over });

test('workouts completed in an earlier week are un-ticked and archived; this week stays ticked', async () => {
  const ws = weekStartOf(0);
  const oldDone = await mk({ title: 'Old', completed: true, completedAt: new Date(ws.getTime() - 2 * 864e5) });
  const newDone = await mk({ title: 'New', completed: true, completedAt: new Date(ws.getTime() + 3600e3) });
  const res = await request(app).get('/api/workouts?tz=0').set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(200);
  const byTitle = Object.fromEntries(res.body.items.map((w) => [w.title, w]));
  expect(byTitle.Old.completed).toBe(false);
  expect(byTitle.New.completed).toBe(true);
  expect(res.body.items.filter((w) => w.archived).length).toBe(0); // archived copies hidden
  expect(res.body.total).toBe(2);
  const copies = await Workout.find({ user: uid, archived: true, title: 'Old' });
  expect(copies.length).toBe(1);
  expect(copies[0].completed).toBe(true);
  expect(copies[0].completedAt.getTime()).toBe(oldDone.completedAt.getTime());
});

test('reset is idempotent and does not create duplicate history', async () => {
  await request(app).get('/api/workouts?tz=0').set('Authorization', `Bearer ${token}`);
  await Promise.all([1, 2, 3].map(() => request(app).get('/api/dashboard?tz=0').set('Authorization', `Bearer ${token}`)));
  expect(await Workout.countDocuments({ user: uid, archived: true, title: 'Old' })).toBe(1);
});

test('dashboard counts only the real plan, history still feeds analytics', async () => {
  const d = await request(app).get('/api/dashboard?tz=0').set('Authorization', `Bearer ${token}`);
  expect(d.body.workouts.total).toBe(2);
  expect(d.body.workouts.completed).toBe(1);
  const a = await request(app).get('/api/analytics?range=all&tz=0').set('Authorization', `Bearer ${token}`);
  expect(a.body.stats.workoutsCompleted).toBe(2); // this week's tick + archived history
});
