process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../models/User');
const ContactMessage = require('../models/ContactMessage');

let admin, member, memberId;
beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) await mongoose.connect(process.env.TEST_MONGO_URI); else { const { MongoMemoryServer } = require('mongodb-memory-server'); const m = await MongoMemoryServer.create(); await mongoose.connect(m.getUri()); }
  const reg = async (u) => (await request(app).post('/api/auth/register').field({ name: u, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' })).body.token;
  member = await reg('ctmember'); const at = await reg('ctadmin');
  await User.updateOne({ username: 'ctadmin' }, { role: 'admin' });
  admin = at; memberId = (await User.findOne({ username: 'ctmember' }))._id.toString();
});
afterAll(async () => { await mongoose.disconnect(); });

const body = (o = {}) => ({ name: 'Hadi', username: '@CtMember', email: 'h@t.com', reason: 'blocked', message: 'Please unblock my account, it was a mistake.', ...o });
let id;

test('public user can send a message (no login) and it is saved', async () => {
  const r = await request(app).post('/api/contact').send(body());
  expect(r.status).toBe(201);
  const d = await ContactMessage.findOne({ email: 'h@t.com' });
  expect(d.username).toBe('ctmember'); expect(d.status).toBe('new'); id = d._id.toString();
});
test('validation errors return 400', async () => {
  expect((await request(app).post('/api/contact').send(body({ message: 'short' }))).status).toBe(400);
  expect((await request(app).post('/api/contact').send(body({ email: 'nope' }))).status).toBe(400);
  const rr = await request(app).post('/api/contact').send(body({ reason: 'x' })); expect(rr.status).toBe(201); expect((await ContactMessage.findOne().sort({ _id: -1 })).reason).toBe('blocked'); // unknown reason falls back
});
test('honeypot saves nothing', async () => {
  const before = await ContactMessage.countDocuments();
  const r = await request(app).post('/api/contact').send(body({ website: 'http://spam' }));
  expect(r.status).toBe(201);
  expect(await ContactMessage.countDocuments()).toBe(before);
});
test('admin list needs admin', async () => {
  expect((await request(app).get('/api/admin/contact')).status).toBe(401);
  expect((await request(app).get('/api/admin/contact').set('Authorization', `Bearer ${member}`)).status).toBe(403);
});
test('admin sees message with matched account and new count', async () => {
  const r = await request(app).get('/api/admin/contact').set('Authorization', `Bearer ${admin}`);
  expect(r.status).toBe(200); expect(r.body.newCount).toBeGreaterThan(0);
  const m = r.body.items.find((x) => x._id === id);
  expect(m.account.username).toBe('ctmember');
});
test('admin can resolve, reject bad status, and delete', async () => {
  const h = { Authorization: `Bearer ${admin}` };
  expect((await request(app).patch(`/api/admin/contact/${id}`).set(h).send({ status: 'resolved' })).status).toBe(200);
  expect((await ContactMessage.findById(id)).status).toBe('resolved');
  expect((await request(app).patch(`/api/admin/contact/${id}`).set(h).send({ status: 'zzz' })).status).toBe(400);
  expect((await request(app).delete(`/api/admin/contact/${id}`).set(h)).status).toBe(200);
  expect(await ContactMessage.findById(id)).toBeNull();
});
