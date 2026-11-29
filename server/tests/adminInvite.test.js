process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User');

let main, member, other, memberId, otherId;
const H = (t) => ({ Authorization: `Bearer ${t}` });
const mails = () => global.__mails || [];
const lastTo = (to) => [...mails()].reverse().find((m) => m.to === to);
const tokenOf = (m) => m.text.match(/admin-invite\/([a-f0-9]{64})/)[1];
const otpOf = (m) => m.text.match(/code is (\d{6})/)[1];

beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI); else { const { MongoMemoryServer } = require('mongodb-memory-server'); const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri()); }
  const reg = async (u) => (await request(app).post('/api/auth/register').field({ name: u, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' })).body.token;
  main = await reg('invmain'); member = await reg('invmember'); other = await reg('invother');
  await User.updateOne({ username: 'invmain' }, { role: 'admin' });
  main = (await request(app).post('/api/auth/login').send({ identifier: 'invmain', password: 'secret1' })).body.token;
  memberId = (await User.findOne({ username: 'invmember' }))._id.toString();
  otherId = (await User.findOne({ username: 'invother' }))._id.toString();
});
afterAll(async () => { await mongoose.disconnect(); });

let token, inviteId;

test('only the Main Admin can invite; normal users get 403', async () => {
  expect((await request(app).post('/api/admin/access/invites').set(H(member)).send({ userId: otherId })).status).toBe(403);
  expect((await request(app).get('/api/admin/access').set(H(member))).status).toBe(403);
});

test('invitation goes only to the registered email of that user id (request email is ignored)', async () => {
  const before = mails().length;
  const r = await request(app).post('/api/admin/access/invites').set(H(main)).send({ userId: memberId, email: 'attacker@evil.com' });
  expect(r.status).toBe(201);
  expect(mails().length).toBe(before + 1);
  expect(mails().at(-1).to).toBe('invmember@t.com');
  expect(mails().some((m) => m.to === 'attacker@evil.com')).toBe(false);
  token = tokenOf(mails().at(-1)); inviteId = r.body.invite._id;
});

test('unknown / invalid user id sends no email', async () => {
  const before = mails().length;
  expect((await request(app).post('/api/admin/access/invites').set(H(main)).send({ userId: new mongoose.Types.ObjectId().toString() })).status).toBe(404);
  expect((await request(app).post('/api/admin/access/invites').set(H(main)).send({ userId: 'nope' })).status).toBe(404);
  expect((await request(app).post('/api/admin/access/invites').set(H(main)).send({ email: 'x@y.com' })).status).toBe(404);
  expect(mails().length).toBe(before);
});

test('cannot invite an admin or a blocked user', async () => {
  const adminId = (await User.findOne({ username: 'invmain' }))._id.toString();
  expect((await request(app).post('/api/admin/access/invites').set(H(main)).send({ userId: adminId })).status).toBe(400);
  await User.updateOne({ username: 'invother' }, { isBlocked: true });
  expect((await request(app).post('/api/admin/access/invites').set(H(main)).send({ userId: otherId })).status).toBe(400);
  await User.updateOne({ username: 'invother' }, { isBlocked: false });
});

test('bad link token is rejected, good link shows masked email', async () => {
  expect((await request(app).get('/api/admin-invite/' + 'a'.repeat(64))).status).toBe(404);
  expect((await request(app).get('/api/admin-invite/short')).status).toBe(404);
  const r = await request(app).get('/api/admin-invite/' + token);
  expect(r.status).toBe(200); expect(r.body.email).not.toContain('invmember@'); expect(r.body.email).toContain('@t.com');
});

test('OTP: sent to registered email, cooldown, wrong code, then correct code', async () => {
  const r = await request(app).post(`/api/admin-invite/${token}/send-otp`);
  expect(r.status).toBe(200);
  const m = lastTo('invmember@t.com'); const otp = otpOf(m);
  expect((await request(app).post(`/api/admin-invite/${token}/send-otp`)).status).toBe(429); // cooldown
  const wrong = otp === '000000' ? '111111' : '000000';
  expect((await request(app).post(`/api/admin-invite/${token}/verify-otp`).send({ otp: wrong })).status).toBe(400);
  expect((await request(app).post(`/api/admin-invite/${token}/verify-otp`).send({ otp: 'abc' })).status).toBe(400);
  const ok = await request(app).post(`/api/admin-invite/${token}/verify-otp`).send({ otp });
  expect(ok.status).toBe(200); expect(ok.body.status).toBe('verified');
});

test('request appears for the Main Admin; confirm needs permissions', async () => {
  const l = await request(app).get('/api/admin/access').set(H(main));
  expect(l.body.requests.length).toBe(1);
  expect(l.body.requests[0].user.email).toBe('invmember@t.com');
  expect((await request(app).post(`/api/admin/access/invites/${inviteId}/confirm`).set(H(main)).send({ permissions: [] })).status).toBe(400);
  expect((await request(app).post(`/api/admin/access/invites/${inviteId}/confirm`).set(H(main)).send({ permissions: ['everything'] })).status).toBe(400);
  const c = await request(app).post(`/api/admin/access/invites/${inviteId}/confirm`).set(H(main)).send({ permissions: ['tickets', 'contact'] });
  expect(c.status).toBe(200);
});

test('new admin gets only the assigned sections (enforced on the backend)', async () => {
  const me = (await request(app).get('/api/auth/me').set(H(member))).body.user;
  expect(me.role).toBe('admin'); expect(me.isMainAdmin).toBe(false); expect(me.permissions.sort()).toEqual(['contact', 'tickets']);
  expect((await request(app).get('/api/admin/tickets').set(H(member))).status).toBe(200);
  expect((await request(app).get('/api/admin/contact').set(H(member))).status).toBe(200);
  expect((await request(app).get('/api/admin/users').set(H(member))).status).toBe(403);
  expect((await request(app).get('/api/admin/stats').set(H(member))).status).toBe(403);
  expect((await request(app).get('/api/admin/announcements').set(H(member))).status).toBe(403);
});

test('new admin cannot make anyone admin or manage admin access', async () => {
  await User.updateOne({ username: 'invmember' }, { adminPermissions: ['tickets', 'contact', 'users'] });
  expect((await request(app).patch(`/api/admin/users/${otherId}`).set(H(member)).send({ role: 'admin' })).status).toBe(403);
  expect((await request(app).get('/api/admin/access').set(H(member))).status).toBe(403);
  expect((await request(app).post('/api/admin/access/invites').set(H(member)).send({ userId: otherId })).status).toBe(403);
  expect((await User.findOne({ username: 'invother' })).role).toBe('user');
  // cannot touch the Main Admin either
  const mainId = (await User.findOne({ username: 'invmain' }))._id.toString();
  expect((await request(app).patch(`/api/admin/users/${mainId}`).set(H(member)).send({ isBlocked: true })).status).toBe(403);
});

test('Main Admin changes permissions, then revokes: user is a normal user again', async () => {
  const u = await request(app).patch(`/api/admin/access/admins/${memberId}`).set(H(main)).send({ permissions: ['announcements'] });
  expect(u.status).toBe(200);
  expect((await request(app).get('/api/admin/tickets').set(H(member))).status).toBe(403);
  expect((await request(app).get('/api/admin/announcements').set(H(member))).status).toBe(200);
  expect((await request(app).patch(`/api/admin/access/admins/${memberId}`).set(H(main)).send({ permissions: [] })).status).toBe(400);
  expect((await request(app).delete(`/api/admin/access/admins/${memberId}`).set(H(member))).status).toBe(403);
  expect((await request(app).delete(`/api/admin/access/admins/${memberId}`).set(H(main))).status).toBe(200);
  const me = (await request(app).get('/api/auth/me').set(H(member))).body.user;
  expect(me.role).toBe('user'); expect(me.permissions).toEqual([]);
  expect((await request(app).get('/api/admin/announcements').set(H(member))).status).toBe(403);
});

test('Main Admin cannot be revoked through the admin list', async () => {
  const mainId = (await User.findOne({ username: 'invmain' }))._id.toString();
  expect((await request(app).delete(`/api/admin/access/admins/${mainId}`).set(H(main))).status).toBe(404);
});

test('if the registered email changes, the old link and OTP stop working', async () => {
  await request(app).post('/api/admin/access/invites').set(H(main)).send({ userId: otherId });
  const t = tokenOf(lastTo('invother@t.com'));
  await User.updateOne({ username: 'invother' }, { email: 'changed@t.com' });
  const before = mails().length;
  expect((await request(app).post(`/api/admin-invite/${t}/send-otp`)).status).toBe(404);
  expect(mails().length).toBe(before);
});

test('a new invitation cancels the older one; unverified request cannot be confirmed', async () => {
  await User.updateOne({ username: 'invother' }, { email: 'invother@t.com' });
  const a = await request(app).post('/api/admin/access/invites').set(H(main)).send({ userId: otherId });
  const t1 = tokenOf(lastTo('invother@t.com'));
  await request(app).post('/api/admin/access/invites').set(H(main)).send({ userId: otherId });
  expect((await request(app).get('/api/admin-invite/' + t1)).status).toBe(404);
  expect((await request(app).post(`/api/admin/access/invites/${a.body.invite._id}/confirm`).set(H(main)).send({ permissions: ['users'] })).status).toBe(400);
});
