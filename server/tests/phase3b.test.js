process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const User = require('../models/User');
const Workout = require('../models/Workout');
const Meal = require('../models/Meal');
const Follow = require('../models/Follow');
const Notification = require('../models/Notification');

let mongod; const T = {}, ID = {};
const auth = (n) => ({ Authorization: `Bearer ${T[n]}` });
const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const sync = (n, time, date = today) => request(app).post('/api/notifications/sync').set(auth(n)).send({ date, time, tz: 0 });
const keys = async (n) => (await Notification.find({ user: ID[n] })).map((x) => x.key);

beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) { await mongoose.connect(process.env.TEST_MONGO_URI); await mongoose.connection.dropDatabase(); }
  else { mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()); }
  for (const u of ['amy', 'ben', 'cat', 'dan']) {
    const r = await request(app).post('/api/auth/register').field({ name: `${u} Person`, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' });
    T[u] = r.body.token; ID[u] = r.body.user._id;
  }
  await User.create({ name: 'Boss', username: 'boss', email: 'boss@t.com', password: 'secret1', role: 'admin' });
  await request(app).put('/api/users/profile').set(auth('cat')).send({ isPublic: false }); // cat is private
});
afterAll(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop(); });

describe('notifications: reminders', () => {
  it('needs login', async () => { expect((await request(app).get('/api/notifications')).status).toBe(401); });

  it('creates nothing before the reminder time', async () => {
    await Workout.create({ user: ID.amy, title: 'Leg day', category: 'strength', exercises: [{ name: 'Squat', sets: 3, reps: 10 }], scheduledDate: new Date() });
    const r = await sync('amy', '09:00');
    expect(r.body.created).toBe(0);
  });

  it('after the reminder time: workout + meal reminder, once only', async () => {
    const r = await sync('amy', '19:00');
    expect(r.body.created).toBe(2);
    expect((await keys('amy')).sort()).toEqual([`mr:${today}`, `wr:${today}`]);
    const again = await sync('amy', '19:30');
    expect(again.body.created).toBe(0); // dedupe
    expect(again.body.unread).toBe(2);
    const list = await request(app).get('/api/notifications').set(auth('amy'));
    expect(list.body.items.find((n) => n.type === 'workout_reminder').title).toContain('Leg day');
  });

  it('respects the preferences and the custom time', async () => {
    await request(app).put('/api/users/settings').set(auth('ben')).send({ notifications: { workoutReminder: false, mealReminder: false, reminderTime: '20:00' } });
    await Workout.create({ user: ID.ben, title: 'Run', category: 'cardio', exercises: [{ name: 'Run', sets: 1, reps: 1 }], scheduledDate: new Date() });
    expect((await sync('ben', '21:00')).body.created).toBe(0);
    await request(app).put('/api/users/settings').set(auth('ben')).send({ notifications: { mealReminder: true } });
    expect((await sync('ben', '19:59')).body.created).toBe(0); // before 20:00
    expect((await sync('ben', '20:00')).body.created).toBe(1);   // meal reminder only
    expect(await keys('ben')).toEqual([`mr:${today}`]);
  });

  it('no meal reminder when a meal is already logged', async () => {
    await Meal.create({ user: ID.dan, date: today, mealType: 'lunch', items: [{ name: 'Rice', calories: 500, protein: 10, carbs: 100, fat: 2 }] });
    await sync('dan', '23:00');
    expect(await keys('dan')).not.toContain(`mr:${today}`);
  });
});

describe('notifications: goals + weekly summary', () => {
  it('calorie alert when over the goal by more than 10%', async () => {
    await Meal.create({ user: ID.dan, date: today, mealType: 'dinner', items: [{ name: 'Feast', calories: 2500, protein: 50, carbs: 300, fat: 90 }] });
    await sync('dan', '10:00');
    expect(await keys('dan')).toContain(`gc:${today}`);
  });

  it('weekly workout goal reached', async () => {
    await request(app).put('/api/users/goals').set(auth('cat')).send({ weeklyWorkouts: 2 });
    for (let i = 0; i < 2; i++) await Workout.create({ user: ID.cat, title: `C${i}`, category: 'hiit', exercises: [{ name: 'x', sets: 1, reps: 1 }], completed: true, completedAt: new Date(), scheduledDate: new Date() });
    await sync('cat', '10:00');
    expect((await keys('cat')).some((k) => k.startsWith('gw:'))).toBe(true);
  });

  it('target weight reached', async () => {
    await request(app).put('/api/users/goals').set(auth('dan')).send({ targetWeight: 70 });
    await request(app).post('/api/progress').set(auth('dan')).send({ date: today, weight: 70.3 });
    await sync('dan', '10:00');
    expect(await keys('dan')).toContain('gt:70');
  });

  it('weekly summary for last week, only with activity and only if the account existed', async () => {
    await User.collection.updateOne({ _id: new mongoose.Types.ObjectId(ID.ben) }, { $set: { createdAt: new Date(Date.now() - 40 * 864e5) } }); // createdAt is immutable in mongoose
    await Workout.create({ user: ID.ben, title: 'Old', category: 'strength', exercises: [{ name: 'x', sets: 1, reps: 1 }], completed: true, completedAt: new Date(Date.now() - 7 * 864e5), scheduledDate: new Date(Date.now() - 7 * 864e5) });
    const r = await sync('ben', '08:00');
    expect((await keys('ben')).some((k) => k.startsWith('ws:'))).toBe(true);
    expect(r.body.created).toBeGreaterThanOrEqual(1);
    const noAct = await sync('amy', '08:00');
    expect((await keys('amy')).some((k) => k.startsWith('ws:'))).toBe(false); // new account, no last-week activity
    expect(noAct.status).toBe(200);
  });

  it('weeklySummary preference off = no summary', async () => {
    await User.collection.updateOne({ _id: new mongoose.Types.ObjectId(ID.cat) }, { $set: { createdAt: new Date(Date.now() - 40 * 864e5) } });
    await Workout.create({ user: ID.cat, title: 'Old', category: 'strength', exercises: [{ name: 'x', sets: 1, reps: 1 }], completed: true, completedAt: new Date(Date.now() - 7 * 864e5), scheduledDate: new Date(Date.now() - 7 * 864e5) });
    await request(app).put('/api/users/settings').set(auth('cat')).send({ notifications: { weeklySummary: false } });
    await sync('cat', '08:00');
    expect((await keys('cat')).some((k) => k.startsWith('ws:'))).toBe(false);
  });
});

describe('notifications: manage', () => {
  it('list, mark one read, mark all, delete, clear - only your own', async () => {
    const list = (await request(app).get('/api/notifications').set(auth('amy'))).body;
    expect(list.items.length).toBe(2); expect(list.unread).toBe(2);
    const id = list.items[0]._id;
    expect((await request(app).patch(`/api/notifications/${id}/read`).set(auth('ben'))).status).toBe(404); // not ben's
    expect((await request(app).delete(`/api/notifications/${id}`).set(auth('ben'))).status).toBe(404);
    expect((await request(app).patch('/api/notifications/nope/read').set(auth('amy'))).status).toBe(404);
    expect((await request(app).patch(`/api/notifications/${id}/read`).set(auth('amy'))).body.read).toBe(true);
    expect((await request(app).get('/api/notifications').set(auth('amy'))).body.unread).toBe(1);
    expect((await request(app).get('/api/notifications?unread=true').set(auth('amy'))).body.items.length).toBe(1);
    await request(app).post('/api/notifications/read-all').set(auth('amy'));
    expect((await request(app).get('/api/notifications').set(auth('amy'))).body.unread).toBe(0);
    expect((await request(app).delete(`/api/notifications/${id}`).set(auth('amy'))).status).toBe(200);
    await request(app).delete('/api/notifications').set(auth('amy'));
    expect((await request(app).get('/api/notifications').set(auth('amy'))).body.items.length).toBe(0);
    expect((await keys('ben')).length).toBeGreaterThan(0); // untouched
  });
});

describe('people: find, follow, privacy', () => {
  it('search lists public members only (not me, private users or admins)', async () => {
    const r = await request(app).get('/api/people').set(auth('amy'));
    const names = r.body.items.map((u) => u.username).sort();
    expect(names).toEqual(['ben', 'dan']);
    expect(JSON.stringify(r.body)).not.toMatch(/@t\.com|password/);
    const q = await request(app).get('/api/people?q=BEN').set(auth('amy'));
    expect(q.body.items.map((u) => u.username)).toEqual(['ben']);
    const rx = await request(app).get('/api/people?q=.*').set(auth('amy'));
    expect(rx.status).toBe(200); expect(rx.body.items.length).toBe(0); // regex characters are escaped
  });

  it('follow / unfollow with counts and a single notification', async () => {
    await request(app).delete('/api/notifications').set(auth('ben'));
    let r = await request(app).post('/api/people/ben/follow').set(auth('amy'));
    expect(r.body).toEqual({ isFollowing: true, followers: 1 });
    r = await request(app).post('/api/people/ben/follow').set(auth('amy')); // again
    expect(r.body.followers).toBe(1);
    const n = (await request(app).get('/api/notifications').set(auth('ben'))).body.items.filter((x) => x.type === 'follow');
    expect(n.length).toBe(1); expect(n[0].title).toContain('amy Person'); expect(n[0].link).toBe('/people/amy');
    const s = await request(app).get('/api/people?q=ben').set(auth('amy'));
    expect(s.body.items[0].isFollowing).toBe(true);
    r = await request(app).delete('/api/people/ben/follow').set(auth('amy'));
    expect(r.body).toEqual({ isFollowing: false, followers: 0 });
    await request(app).post('/api/people/ben/follow').set(auth('amy')); // follow again for later tests
    await request(app).post('/api/people/dan/follow').set(auth('amy'));
  });

  it('cannot follow yourself, private members, admins or strangers', async () => {
    expect((await request(app).post('/api/people/amy/follow').set(auth('amy'))).status).toBe(400);
    expect((await request(app).post('/api/people/cat/follow').set(auth('amy'))).status).toBe(403);
    expect((await request(app).post('/api/people/boss/follow').set(auth('amy'))).status).toBe(404);
    expect((await request(app).post('/api/people/nobody/follow').set(auth('amy'))).status).toBe(404);
  });

  it('public profile shows activity only - never private details', async () => {
    const r = await request(app).get(`/api/people/dan?date=${today}&tz=0`).set(auth('amy'));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ username: 'dan', isFollowing: true, isSelf: false, followers: 1, following: 0 });
    expect(r.body.activity).toHaveProperty('workouts30');
    const txt = JSON.stringify(r.body);
    expect(txt).not.toMatch(/dan@t\.com|password|weight|calories|settings/i);
  });

  it('private profile: 403 for others, visible to its owner; admins are hidden', async () => {
    expect((await request(app).get('/api/people/cat').set(auth('amy'))).status).toBe(403);
    const self = await request(app).get('/api/people/cat').set(auth('cat'));
    expect(self.status).toBe(200); expect(self.body.isSelf).toBe(true);
    expect((await request(app).get('/api/people/boss').set(auth('amy'))).status).toBe(404);
    expect((await request(app).get('/api/people/ghost').set(auth('amy'))).status).toBe(404);
  });

  it('following / followers lists; going private hides you from them', async () => {
    let r = await request(app).get('/api/people/me/following').set(auth('amy'));
    expect(r.body.items.map((u) => u.username).sort()).toEqual(['ben', 'dan']);
    r = await request(app).get('/api/people/me/followers').set(auth('ben'));
    expect(r.body.items.map((u) => u.username)).toEqual(['amy']);
    await request(app).put('/api/users/profile').set(auth('dan')).send({ isPublic: false });
    r = await request(app).get('/api/people/me/following').set(auth('amy'));
    expect(r.body.items.map((u) => u.username)).toEqual(['ben']);
    expect((await request(app).get('/api/people/dan').set(auth('amy'))).status).toBe(403);
    expect((await request(app).get('/api/people').set(auth('amy'))).body.items.map((u) => u.username)).toEqual(['ben']);
  });
});

describe('cleanup + data export', () => {
  it('my-data includes notifications and social links', async () => {
    const r = await request(app).get('/api/export/my-data').set(auth('amy'));
    expect(r.body.social.following).toEqual(expect.arrayContaining(['ben']));
    expect(Array.isArray(r.body.notifications)).toBe(true);
  });

  it('deleting an account removes its follows and the notices it caused', async () => {
    expect(await Follow.countDocuments({ follower: ID.amy })).toBeGreaterThan(0);
    expect(await Notification.countDocuments({ key: `f:${ID.amy}` })).toBeGreaterThan(0);
    const r = await request(app).delete('/api/users/me').set(auth('amy')).send({ password: 'secret1' });
    expect(r.status).toBe(200);
    expect(await Follow.countDocuments({ $or: [{ follower: ID.amy }, { following: ID.amy }] })).toBe(0);
    expect(await Notification.countDocuments({ $or: [{ user: ID.amy }, { key: `f:${ID.amy}` }] })).toBe(0);
    const f = await request(app).get('/api/people/me/followers').set(auth('ben'));
    expect(f.body.items).toEqual([]);
  });
});
