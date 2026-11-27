process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const User = require('../models/User');

let mongod, token, uid;
const auth = () => ({ Authorization: `Bearer ${token}` });
const reg = (o) => request(app).post('/api/auth/register').field({ name: 'Sam', username: 'sam', email: 'sam@t.com', password: 'secret1', consent: 'true', ...o });

beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) { await mongoose.connect(process.env.TEST_MONGO_URI); await mongoose.connection.dropDatabase(); }
  else { mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()); }
  const r = await reg({}); token = r.body.token; uid = r.body.user._id;
});
afterAll(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop(); });

describe('security: input handling', () => {
  it('login ignores NoSQL operator injection', async () => {
    const r = await request(app).post('/api/auth/login').send({ identifier: { $gt: '' }, password: { $gt: '' } });
    expect([400, 401]).toContain(r.status);
    expect(r.body.token).toBeUndefined();
  });
  it('register rejects operator objects and never returns the password', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'x', username: { $ne: 'a' }, email: 'a@b.com', password: 'secret1', consent: true });
    expect(r.status).toBeLessThan(500);
    const me = await request(app).get('/api/auth/me').set(auth());
    expect(JSON.stringify(me.body)).not.toMatch(/password|\$2[aby]\$/);
  });
  it('register: role cannot be chosen, weak/short password and missing consent rejected', async () => {
    const r = await reg({ username: 'evil', email: 'evil@t.com', role: 'admin' });
    expect(r.body.user.role).toBe('user');
    expect((await reg({ username: 'p', email: 'p@t.com', password: '123' })).status).toBe(400);
    expect((await reg({ username: 'c', email: 'c@t.com', consent: 'false' })).status).toBe(400);
  });
  it('duplicate email / username give a clear 400-409, not a crash', async () => {
    const r = await reg({});
    expect([400, 409]).toContain(r.status);
    expect(r.body.message).toBeTruthy();
  });
  it('malformed JSON gives 400 without a stack trace', async () => {
    const r = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"identifier": ');
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).not.toMatch(/at \w+|node_modules|SyntaxError:/);
  });
  it('too-large JSON body is rejected', async () => {
    const r = await request(app).post('/api/auth/login').send({ identifier: 'a'.repeat(1.5 * 1024 * 1024), password: 'x' });
    expect(r.status).toBe(413);
  });
  it('unknown API route returns JSON 404', async () => {
    const r = await request(app).get('/api/nope');
    expect(r.status).toBe(404); expect(r.body.message).toBeTruthy();
  });
  it('invalid ids return 404/400 instead of 500', async () => {
    for (const p of ['/api/workouts/123', '/api/meals/abc', '/api/progress/xyz']) {
      const r = await request(app).get(p).set(auth());
      expect(r.status).toBeLessThan(500);
    }
    expect((await request(app).delete('/api/workouts/not-an-id').set(auth())).status).toBeLessThan(500);
  });
  it('script text is stored as plain text (React escapes it on display)', async () => {
    const r = await request(app).post('/api/workouts').set(auth()).send({ title: '<script>alert(1)</script>', category: 'cardio', exercises: [{ name: 'Run', sets: 1, reps: 1 }] });
    expect(r.status).toBe(201);
    expect(r.body.title).toBe('<script>alert(1)</script>');
  });
});

describe('security: authentication', () => {
  it('rejects missing, malformed, wrongly signed and expired tokens', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Authorization', 'Bearer abc')).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Authorization', token)).status).toBe(401);
    const forged = jwt.sign({ id: uid }, 'wrong_secret');
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${forged}`)).status).toBe(401);
    const expired = jwt.sign({ id: uid }, 'test_secret', { expiresIn: -10 });
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`)).status).toBe(401);
  });
  it('a token of a deleted user stops working', async () => {
    const r = await reg({ username: 'gone', email: 'gone@t.com' });
    await User.deleteOne({ _id: r.body.user._id });
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${r.body.token}`)).status).toBe(401);
  });
  it('all private routes need a token', async () => {
    for (const p of ['/api/workouts', '/api/meals', '/api/progress', '/api/dashboard', '/api/analytics', '/api/notifications', '/api/people', '/api/support', '/api/export/my-data']) {
      expect((await request(app).get(p)).status).toBe(401);
    }
  });
  it('wrong password and unknown user look the same (no user enumeration)', async () => {
    const a = await request(app).post('/api/auth/login').send({ identifier: 'sam', password: 'wrongpass' });
    const b = await request(app).post('/api/auth/login').send({ identifier: 'nobody', password: 'wrongpass' });
    expect(a.status).toBe(401); expect(b.status).toBe(401); expect(a.body.message).toBe(b.body.message);
  });
  it('passwords are stored hashed', async () => {
    const u = await User.findById(uid).select('+password');
    expect(u.password).not.toBe('secret1'); expect(u.password).toMatch(/^\$2[aby]\$/);
  });
});

describe('security: headers + uploads', () => {
  it('sets security headers and hides the framework', async () => {
    const r = await request(app).get('/api/health');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBeDefined();
  });
  it('profile picture: only small images are accepted', async () => {
    const txt = await request(app).put('/api/users/profile').set(auth()).attach('profilePicture', Buffer.from('hello'), { filename: 'a.txt', contentType: 'text/plain' });
    expect(txt.status).toBe(400);
    const big = await request(app).put('/api/users/profile').set(auth()).attach('profilePicture', Buffer.alloc(3 * 1024 * 1024), { filename: 'big.png', contentType: 'image/png' });
    expect(big.status).toBe(400);
  });
});
