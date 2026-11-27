process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const Workout = require('../models/Workout');
const Notification = require('../models/Notification');
const Announcement = require('../models/Announcement');

let mongod; const T = {}, ID = {};
const auth = (n) => ({ Authorization: `Bearer ${T[n]}` });
const ticket = { subject: 'Cannot add meal', category: 'bug', message: 'The meal form shows an error when I save.' };
let tid;

beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) { await mongoose.connect(process.env.TEST_MONGO_URI); await mongoose.connection.dropDatabase(); }
  else { mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()); }
  for (const u of ['uma', 'vic', 'wes']) {
    const r = await request(app).post('/api/auth/register').field({ name: `${u} Person`, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' });
    T[u] = r.body.token; ID[u] = r.body.user._id;
  }
  await User.create({ name: 'Boss', username: 'boss', email: 'boss@t.com', password: 'secret1', role: 'admin', consentGiven: true });
  await User.create({ name: 'Boss Two', username: 'boss2', email: 'boss2@t.com', password: 'secret1', role: 'admin', consentGiven: true });
  const l = await request(app).post('/api/auth/login').send({ identifier: 'boss', password: 'secret1' });
  T.boss = l.body.token; ID.boss = l.body.user._id;
  ID.boss2 = String((await User.findOne({ username: 'boss2' }))._id);
});
afterAll(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop(); });

describe('admin access control', () => {
  it('normal users and guests cannot use admin APIs', async () => {
    for (const path of ['/api/admin/stats', '/api/admin/users', '/api/admin/tickets', '/api/admin/announcements']) {
      expect((await request(app).get(path)).status).toBe(401);
      expect((await request(app).get(path).set(auth('uma'))).status).toBe(403);
    }
    expect((await request(app).delete(`/api/admin/users/${ID.vic}`).set(auth('uma'))).status).toBe(403);
    expect((await request(app).post('/api/admin/announcements').set(auth('uma')).send({ title: 'Hi', message: 'Hacked' })).status).toBe(403);
  });
  it('a user cannot make themselves admin', async () => {
    await request(app).put('/api/users/profile').set(auth('uma')).send({ role: 'admin' });
    expect((await User.findById(ID.uma)).role).toBe('user');
  });
});

describe('support tickets (user side)', () => {
  it('needs login and validates input', async () => {
    expect((await request(app).post('/api/support').send(ticket)).status).toBe(401);
    expect((await request(app).post('/api/support').set(auth('uma')).send({ ...ticket, subject: 'ab' })).status).toBe(400);
    expect((await request(app).post('/api/support').set(auth('uma')).send({ ...ticket, message: 'hey' })).status).toBe(400);
    expect((await request(app).post('/api/support').set(auth('uma')).send({ ...ticket, category: 'feedback', rating: 9 })).status).toBe(400);
  });
  it('creates a ticket and lists only my own', async () => {
    const r = await request(app).post('/api/support').set(auth('uma')).send(ticket);
    expect(r.status).toBe(201); expect(r.body.status).toBe('open'); tid = r.body._id;
    await request(app).post('/api/support').set(auth('vic')).send({ subject: 'Vic question', category: 'feedback', message: 'Great app really', rating: 5 });
    const mine = await request(app).get('/api/support').set(auth('uma'));
    expect(mine.body.items.map((t) => t.subject)).toEqual(['Cannot add meal']);
  });
  it('other users cannot read or reply to my ticket', async () => {
    expect((await request(app).get(`/api/support/${tid}`).set(auth('vic'))).status).toBe(404);
    expect((await request(app).post(`/api/support/${tid}/reply`).set(auth('vic')).send({ message: 'hi' })).status).toBe(404);
    expect((await request(app).patch(`/api/support/${tid}/close`).set(auth('vic'))).status).toBe(404);
    expect((await request(app).get('/api/support/nope').set(auth('uma'))).status).toBe(404);
  });
  it('limits open tickets to 10 per user', async () => {
    for (let i = 0; i < 9; i++) await request(app).post('/api/support').set(auth('wes')).send({ ...ticket, subject: `Ticket ${i}` });
    expect((await request(app).post('/api/support').set(auth('wes')).send({ ...ticket, subject: 'Ticket 9' })).status).toBe(201);
    expect((await request(app).post('/api/support').set(auth('wes')).send({ ...ticket, subject: 'Ticket 10' })).status).toBe(400);
  });
});

describe('support tickets (admin side)', () => {
  it('lists, filters and opens tickets', async () => {
    const all = await request(app).get('/api/admin/tickets?limit=50').set(auth('boss'));
    expect(all.body.total).toBe(12);
    const fb = await request(app).get('/api/admin/tickets?category=feedback').set(auth('boss'));
    expect(fb.body.items.length).toBe(1); expect(fb.body.items[0].rating).toBe(5);
    const q = await request(app).get('/api/admin/tickets?q=cannot').set(auth('boss'));
    expect(q.body.items.length).toBe(1);
    const one = await request(app).get(`/api/admin/tickets/${tid}`).set(auth('boss'));
    expect(one.body.user.username).toBe('uma');
  });
  it('reply moves it to in_progress and notifies the user', async () => {
    const r = await request(app).post(`/api/admin/tickets/${tid}/reply`).set(auth('boss')).send({ message: 'We are looking into it.' });
    expect(r.status).toBe(200); expect(r.body.status).toBe('in_progress'); expect(r.body.replies[0].role).toBe('admin');
    const n = (await request(app).get('/api/notifications').set(auth('uma'))).body.items;
    expect(n.some((x) => x.title.includes('Support replied'))).toBe(true);
    const mine = await request(app).get(`/api/support/${tid}`).set(auth('uma'));
    expect(mine.body.replies.length).toBe(1);
  });
  it('user answers; resolved reopens; closed blocks replies', async () => {
    await request(app).patch(`/api/admin/tickets/${tid}`).set(auth('boss')).send({ status: 'resolved' });
    expect((await Ticket.findById(tid)).status).toBe('resolved');
    const r = await request(app).post(`/api/support/${tid}/reply`).set(auth('uma')).send({ message: 'Still broken' });
    expect(r.body.status).toBe('open');
    await request(app).patch(`/api/support/${tid}/close`).set(auth('uma'));
    expect((await request(app).post(`/api/support/${tid}/reply`).set(auth('uma')).send({ message: 'again' })).status).toBe(400);
    expect((await request(app).post(`/api/admin/tickets/${tid}/reply`).set(auth('boss')).send({ message: 'x' })).status).toBe(400);
    expect((await request(app).patch(`/api/admin/tickets/${tid}`).set(auth('boss')).send({ status: 'weird' })).status).toBe(400);
  });
});

describe('admin: dashboard + users', () => {
  it('stats', async () => {
    const r = await request(app).get('/api/admin/stats').set(auth('boss'));
    expect(r.status).toBe(200);
    expect(r.body.users).toBe(3); expect(r.body.signups.length).toBe(14);
    expect(r.body.tickets.open).toBeGreaterThan(0);
    expect(JSON.stringify(r.body)).not.toMatch(/password/i);
  });
  it('lists and searches users without leaking passwords', async () => {
    const r = await request(app).get('/api/admin/users').set(auth('boss'));
    expect(r.body.total).toBe(5);
    expect(JSON.stringify(r.body)).not.toMatch(/password|\$2[aby]\$/);
    expect((await request(app).get('/api/admin/users?q=VIC').set(auth('boss'))).body.items.length).toBe(1);
    expect((await request(app).get('/api/admin/users?role=admin').set(auth('boss'))).body.total).toBe(2);
    expect((await request(app).get('/api/admin/users?q=.*').set(auth('boss'))).body.total).toBe(0);
  });
  it('block stops login and API use; unblock restores', async () => {
    expect((await request(app).patch(`/api/admin/users/${ID.vic}`).set(auth('boss')).send({ isBlocked: true })).body.isBlocked).toBe(true);
    expect((await request(app).get('/api/dashboard').set(auth('vic'))).status).toBe(403);
    expect((await request(app).post('/api/auth/login').send({ identifier: 'vic', password: 'secret1' })).status).toBe(403);
    await request(app).patch(`/api/admin/users/${ID.vic}`).set(auth('boss')).send({ isBlocked: false });
    expect((await request(app).post('/api/auth/login').send({ identifier: 'vic', password: 'secret1' })).status).toBe(200);
  });
  it('safety rules: not yourself, no blocking/deleting admins, valid values only', async () => {
    expect((await request(app).patch(`/api/admin/users/${ID.boss}`).set(auth('boss')).send({ role: 'user' })).status).toBe(400);
    expect((await request(app).delete(`/api/admin/users/${ID.boss}`).set(auth('boss'))).status).toBe(400);
    expect((await request(app).patch(`/api/admin/users/${ID.boss2}`).set(auth('boss')).send({ isBlocked: true })).status).toBe(400);
    expect((await request(app).delete(`/api/admin/users/${ID.boss2}`).set(auth('boss'))).status).toBe(400);
    expect((await request(app).patch(`/api/admin/users/${ID.vic}`).set(auth('boss')).send({ role: 'god' })).status).toBe(400);
    expect((await request(app).patch(`/api/admin/users/${ID.vic}`).set(auth('boss')).send({ isBlocked: 'yes' })).status).toBe(400);
    expect((await request(app).patch('/api/admin/users/nope').set(auth('boss')).send({ isBlocked: true })).status).toBe(404);
  });
  it('promote and demote', async () => {
    expect((await request(app).patch(`/api/admin/users/${ID.vic}`).set(auth('boss')).send({ role: 'admin' })).body.role).toBe('admin');
    expect((await request(app).get('/api/admin/stats').set(auth('vic'))).status).toBe(200);
    await request(app).patch(`/api/admin/users/${ID.vic}`).set(auth('boss')).send({ role: 'user' });
    expect((await request(app).get('/api/admin/stats').set(auth('vic'))).status).toBe(403);
  });
  it('deleting a user removes all their data', async () => {
    await Workout.create({ user: ID.wes, title: 'W', category: 'cardio', exercises: [{ name: 'x', sets: 1, reps: 1 }] });
    expect((await Ticket.countDocuments({ user: ID.wes }))).toBeGreaterThan(0);
    const r = await request(app).delete(`/api/admin/users/${ID.wes}`).set(auth('boss'));
    expect(r.status).toBe(200);
    expect(await User.findById(ID.wes)).toBeNull();
    expect(await Workout.countDocuments({ user: ID.wes })).toBe(0);
    expect(await Ticket.countDocuments({ user: ID.wes })).toBe(0);
  });
});

describe('announcements', () => {
  let aid;
  it('validates and creates; notifies every active member', async () => {
    expect((await request(app).post('/api/admin/announcements').set(auth('boss')).send({ title: 'x', message: 'ok ok' })).status).toBe(400);
    expect((await request(app).post('/api/admin/announcements').set(auth('boss')).send({ title: 'Maintenance', message: 'Down Sunday 2am', type: 'bad' })).status).toBe(400);
    const r = await request(app).post('/api/admin/announcements').set(auth('boss')).send({ title: 'Maintenance', message: 'Down Sunday 2am', type: 'warning' });
    expect(r.status).toBe(201); aid = r.body.announcement._id;
    expect(r.body.notified).toBe(4); // uma, vic, boss, boss2 (wes was deleted)
    const n = (await request(app).get('/api/notifications').set(auth('uma'))).body.items;
    expect(n.some((x) => x.title === 'Maintenance')).toBe(true);
  });
  it('shows to users while active and not expired', async () => {
    expect((await request(app).get('/api/announcements/active')).status).toBe(401);
    let r = await request(app).get('/api/announcements/active').set(auth('uma'));
    expect(r.body.items.map((a) => a.title)).toEqual(['Maintenance']);
    await request(app).patch(`/api/admin/announcements/${aid}`).set(auth('boss')).send({ active: false });
    expect((await request(app).get('/api/announcements/active').set(auth('uma'))).body.items.length).toBe(0);
    await request(app).patch(`/api/admin/announcements/${aid}`).set(auth('boss')).send({ active: true, expiresAt: new Date(Date.now() - 1000).toISOString() });
    expect((await request(app).get('/api/announcements/active').set(auth('uma'))).body.items.length).toBe(0); // expired
    await request(app).patch(`/api/admin/announcements/${aid}`).set(auth('boss')).send({ expiresAt: null });
    expect((await request(app).get('/api/announcements/active').set(auth('uma'))).body.items.length).toBe(1);
  });
  it('delete removes it and its notifications', async () => {
    expect((await request(app).delete(`/api/admin/announcements/${aid}`).set(auth('boss'))).status).toBe(200);
    expect(await Announcement.countDocuments()).toBe(0);
    expect(await Notification.countDocuments({ key: `a:${aid}` })).toBe(0);
    expect((await request(app).delete(`/api/admin/announcements/${aid}`).set(auth('boss'))).status).toBe(404);
  });
});

describe('privacy', () => {
  it('my-data includes my tickets; account deletion removes them', async () => {
    const d = await request(app).get('/api/export/my-data').set(auth('uma'));
    expect(d.body.tickets.length).toBe(1);
    expect((await request(app).delete('/api/users/me').set(auth('uma')).send({ password: 'secret1' })).status).toBe(200);
    expect(await Ticket.countDocuments({ user: ID.uma })).toBe(0);
  });
});
