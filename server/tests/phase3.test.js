process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const Workout = require('../models/Workout');
const Meal = require('../models/Meal');
const Progress = require('../models/Progress');
const User = require('../models/User');
const { toCsv } = require('../utils/csv');

let mongod, tok, tok2, uid;
const auth = (t) => ({ Authorization: `Bearer ${t}` });
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const at = (n) => new Date(Date.now() - n * 864e5);

beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) { await mongoose.connect(process.env.TEST_MONGO_URI); await mongoose.connection.dropDatabase(); }
  else { mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()); }
  const mk = (u) => request(app).post('/api/auth/register').field({ name: u, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' });
  const a = await mk('zed'); tok = a.body.token; uid = a.body.user._id;
  tok2 = (await mk('kim')).body.token;

  // data for "zed": 3 logged days (2 on the 2200 kcal goal), 3 completed workouts, 2 weights, 1 old workout
  const meal = (date, kcal) => Meal.create({ user: uid, date, mealType: 'lunch', items: [{ name: 'Food', calories: kcal, protein: 100, carbs: 200, fat: 50 }] });
  await meal(today, 2200); await meal(daysAgo(1), 2300); await meal(daysAgo(2), 1000);
  const wk = (n, cat) => Workout.create({ user: uid, title: `W${n}`, category: cat, exercises: [{ name: 'Squat', sets: 3, reps: 10 }], completed: true, completedAt: at(n) });
  await wk(0, 'strength'); await wk(1, 'cardio'); await wk(2, 'strength');
  await Workout.create({ user: uid, title: '=cmd|calc', category: 'other', exercises: [{ name: 'x' }], completed: true, completedAt: at(40) });
  await Progress.create({ user: uid, date: daysAgo(6), weight: 80 });
  await Progress.create({ user: uid, date: today, weight: 79 });
});
afterAll(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop(); });

describe('Settings', () => {
  test('defaults are returned with the user', async () => {
    const r = await request(app).get('/api/auth/me').set(auth(tok));
    expect(r.body.user.settings.theme).toBe('light');
    expect(r.body.user.settings.notifications).toEqual({ workoutReminder: true, mealReminder: true, goalAlerts: true, weeklySummary: true, reminderTime: '18:00' });
  });
  test('update theme + notification prefs', async () => {
    const r = await request(app).put('/api/users/settings').set(auth(tok)).send({ theme: 'dark', notifications: { mealReminder: false, reminderTime: '07:30' } });
    expect(r.status).toBe(200);
    expect(r.body.user.settings.theme).toBe('dark');
    expect(r.body.user.settings.notifications.mealReminder).toBe(false);
    expect(r.body.user.settings.notifications.workoutReminder).toBe(true);
    expect(r.body.user.settings.notifications.reminderTime).toBe('07:30');
  });
  test('rejects bad values', async () => {
    expect((await request(app).put('/api/users/settings').set(auth(tok)).send({ theme: 'neon' })).status).toBe(400);
    expect((await request(app).put('/api/users/settings').set(auth(tok)).send({ notifications: { reminderTime: '25:99' } })).status).toBe(400);
    expect((await request(app).put('/api/users/settings').set(auth(tok)).send({ notifications: { mealReminder: 'yes' } })).status).toBe(400);
    expect((await request(app).put('/api/users/settings').send({ theme: 'dark' })).status).toBe(401);
  });
});

describe('Analytics', () => {
  test('rejects a bad range', async () => {
    expect((await request(app).get('/api/analytics?range=5').set(auth(tok))).status).toBe(400);
  });
  test('7-day range: totals, adherence, streak, weight change', async () => {
    const r = await request(app).get(`/api/analytics?range=7&date=${today}&tz=0`).set(auth(tok));
    expect(r.status).toBe(200);
    const s = r.body.stats;
    expect(s.days).toBe(7);
    expect(s.workoutsCompleted).toBe(3);               // the 40-day-old one is outside
    expect(s.daysLogged).toBe(3);
    expect(s.avgCalories).toBe(Math.round((2200 + 2300 + 1000) / 3));
    expect(s.daysOnTarget).toBe(2);                    // 2200 and 2300 are within 10% of 2200
    expect(s.adherence).toBe(67);
    expect(s.bestStreak).toBe(3);
    expect(s.weightStart).toBe(80); expect(s.weightEnd).toBe(79); expect(s.weightChange).toBe(-1);
    expect(r.body.daily).toHaveLength(7);
    expect(r.body.daily[6]).toMatchObject({ date: today, calories: 2200, workouts: 1 });
    expect(r.body.categories).toEqual([{ category: 'strength', count: 2 }, { category: 'cardio', count: 1 }]);
    expect(r.body.previous.workoutsCompleted).toBe(0);
  });
  test('90-day range includes older workout, all-time starts at first data', async () => {
    const r90 = await request(app).get(`/api/analytics?range=90&date=${today}`).set(auth(tok));
    expect(r90.body.stats.workoutsCompleted).toBe(4);
    expect(r90.body.daily.length).toBe(90);
    const all = await request(app).get(`/api/analytics?range=all&date=${today}`).set(auth(tok));
    expect(all.body.range.from).toBe(daysAgo(40));
    expect(all.body.previous).toBeNull();
    expect(all.body.grouped).toBeUndefined();          // 41 days is still shown day by day
    expect(all.body.daily).toHaveLength(41);
  });
  test('data is private per user', async () => {
    const r = await request(app).get(`/api/analytics?range=30&date=${today}`).set(auth(tok2));
    expect(r.body.stats.workoutsCompleted).toBe(0);
    expect(r.body.stats.daysLogged).toBe(0);
    expect(r.body.stats.avgCalories).toBe(0);
  });
  test('ranges longer than 92 days are grouped by week', async () => {
    const kim = (await User.findOne({ username: 'kim' }))._id;
    await Meal.create({ user: kim, date: daysAgo(150), mealType: 'lunch', items: [{ name: 'Old', calories: 1800 }] });
    const r = await request(app).get(`/api/analytics?range=all&date=${today}`).set(auth(tok2));
    expect(r.body.range.from).toBe(daysAgo(150));
    expect(r.body.grouped).toBe('week');
    expect(r.body.daily).toHaveLength(Math.ceil(151 / 7));
    expect(r.body.daily[0]).toMatchObject({ date: daysAgo(150), calories: 1800 });
    expect(r.body.stats.avgCalories).toBe(1800);
  });
  test('monthly summary: label, weeks, previous month, future month rejected', async () => {
    const r = await request(app).get(`/api/analytics/monthly?month=${today.slice(0, 7)}&date=${today}`).set(auth(tok));
    expect(r.status).toBe(200);
    expect(r.body.month).toBe(today.slice(0, 7));
    expect(r.body.label).toMatch(/\d{4}$/);
    expect(r.body.partial).toBe(true);
    expect(Array.isArray(r.body.weeks)).toBe(true);
    expect(r.body.weeks.reduce((a, w) => a + w.workouts, 0)).toBe(r.body.stats.workoutsCompleted);
    expect(r.body.previous).toBeDefined();
    expect((await request(app).get('/api/analytics/monthly?month=2099-01').set(auth(tok))).status).toBe(400);
  });
});

describe('Export', () => {
  test('csv writer escapes quotes and blocks formula injection', () => {
    const csv = toCsv([{ a: 'x,"y"', b: '=1+1' }], [{ header: 'A', value: (r) => r.a }, { header: 'B', value: (r) => r.b }]);
    expect(csv).toContain('"x,""y"""');
    expect(csv).toContain("'=1+1");
  });
  test('workouts / meals / progress csv', async () => {
    const w = await request(app).get('/api/export/workouts.csv').set(auth(tok));
    expect(w.status).toBe(200);
    expect(w.headers['content-type']).toMatch(/text\/csv/);
    expect(w.headers['content-disposition']).toMatch(/attachment; filename="workouts-/);
    expect(w.text.split('\r\n')[0]).toContain('Title');
    expect(w.text).toContain("'=cmd|calc");             // injection neutralised
    const m = await request(app).get(`/api/export/meals.csv?from=${daysAgo(1)}&to=${today}`).set(auth(tok));
    expect(m.text.trim().split('\r\n')).toHaveLength(3); // header + 2 days
    const p = await request(app).get('/api/export/progress.csv').set(auth(tok));
    expect(p.text.trim().split('\r\n')).toHaveLength(3);
  });
  test('csv only contains the caller\'s data, and needs login', async () => {
    const m = await request(app).get('/api/export/meals.csv').set(auth(tok2));
    expect(m.text.trim().split('\r\n')).toHaveLength(2);   // header + kim's single old meal
    expect(m.text).toContain('Old'); expect(m.text).not.toContain('Food (1'); // none of zed's meals
    expect((await request(app).get('/api/export/meals.csv')).status).toBe(401);
  });
  test('pdf report is a real PDF', async () => {
    const r = await request(app).get(`/api/export/report.pdf?from=${daysAgo(30)}&to=${today}`).set(auth(tok)).buffer(true).parse((res, cb) => {
      const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c)));
    });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.body.slice(0, 5).toString()).toBe('%PDF-');
    expect(r.body.length).toBeGreaterThan(1500);
    expect((await request(app).get(`/api/export/report.pdf?from=${today}&to=${daysAgo(3)}`).set(auth(tok))).status).toBe(400);
  });
  test('my-data json has profile, workouts, meals, progress and no password', async () => {
    const r = await request(app).get('/api/export/my-data').set(auth(tok));
    expect(r.status).toBe(200);
    expect(r.body.workouts).toHaveLength(4); expect(r.body.meals).toHaveLength(3); expect(r.body.progress).toHaveLength(2);
    expect(JSON.stringify(r.body)).not.toMatch(/password/i);
  });
});

describe('Delete account', () => {
  test('needs the right password, then removes the user and all data', async () => {
    expect((await request(app).delete('/api/users/me').set(auth(tok2)).send({})).status).toBe(400);
    expect((await request(app).delete('/api/users/me').set(auth(tok2)).send({ password: 'wrong' })).status).toBe(400);
    const r = await request(app).delete('/api/users/me').set(auth(tok)).send({ password: 'secret1' });
    expect(r.status).toBe(200);
    expect(await User.countDocuments({ _id: uid })).toBe(0);
    expect(await Workout.countDocuments({ user: uid })).toBe(0);
    expect(await Meal.countDocuments({ user: uid })).toBe(0);
    expect(await Progress.countDocuments({ user: uid })).toBe(0);
    expect((await request(app).get('/api/auth/me').set(auth(tok))).status).toBe(401);
  });
  test('admin accounts are protected', async () => {
    const a = await User.create({ name: 'Admin', username: 'adm', email: 'adm@t.com', password: 'secret1', role: 'admin' });
    const login = await request(app).post('/api/auth/login').send({ identifier: 'adm', password: 'secret1' });
    expect((await request(app).delete('/api/users/me').set(auth(login.body.token)).send({ password: 'secret1' })).status).toBe(403);
    expect(await User.countDocuments({ _id: a._id })).toBe(1);
  });
});
