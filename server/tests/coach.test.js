process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const Workout = require('../models/Workout');
const Meal = require('../models/Meal');
const Food = require('../models/Food');
const User = require('../models/User');

let mongod, tok, tok2, realFetch;
const reg = async (u) => (await request(app).post('/api/auth/register').field({ name: u, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' })).body.token;
const auth = (t) => ({ Authorization: `Bearer ${t}` });

// Fake Gemini: returns the queued replies one by one ({call:{name,args}} or {text})
let script = [];
let models = ['gemini-1.5-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3-flash-preview', 'gemini-2.5-pro'];
const { _resetModelCache } = require('../controllers/coachController');
const sent = [];
const gem = (step) => ({ ok: true, json: async () => ({ candidates: [{ content: step.call
  ? { role: 'model', parts: [{ functionCall: { name: step.call.name, args: step.call.args } }] }
  : { role: 'model', parts: [{ text: step.text }] } }] }) });

beforeAll(async () => {
  if (process.env.TEST_MONGO_URI) { await mongoose.connect(process.env.TEST_MONGO_URI); await mongoose.connection.dropDatabase(); }
  else { mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()); }
  tok = await reg('coacha'); tok2 = await reg('coachb');
  realFetch = global.fetch;
  global.fetch = jest.fn(async (url, opts) => {
    if (!String(url).includes(':generateContent')) return { ok: true, json: async () => ({ models: models.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) }) };
    sent.push({ url, opts }); const s = script.shift(); return s.status ? { ok: false, status: s.status } : gem(s); });
});
afterAll(async () => { global.fetch = realFetch; await mongoose.disconnect(); if (mongod) await mongod.stop(); });
beforeEach(() => { _resetModelCache(); delete process.env.GEMINI_MODEL; script = []; sent.length = 0; process.env.GEMINI_API_KEY = 'fake-key'; });

const chat = (t, text, extra = {}) => request(app).post('/api/coach/chat').set(auth(t)).send({ messages: [{ role: 'user', text }], date: '2026-12-02', ...extra });

describe('AI coach', () => {
  test('needs login', async () => { expect((await request(app).post('/api/coach/chat').send({})).status).toBe(401); });
  test('503 when no Gemini key is set', async () => {
    delete process.env.GEMINI_API_KEY;
    const r = await chat(tok, 'hi'); expect(r.status).toBe(503);
  });
  test('validates messages', async () => {
    expect((await request(app).post('/api/coach/chat').set(auth(tok)).send({ messages: [] })).status).toBe(400);
    expect((await request(app).post('/api/coach/chat').set(auth(tok)).send({ messages: [{ role: 'model', text: 'x' }] })).status).toBe(400);
  });
  test('key is sent as a header, never to the client', async () => {
    script = [{ text: 'Salam!' }];
    const r = await chat(tok, 'salam');
    expect(r.body.reply).toBe('Salam!');
    expect(sent[0].opts.headers['x-goog-api-key']).toBe('fake-key');
    expect(JSON.stringify(r.body)).not.toContain('fake-key');
  });

  test('completes a workout, notifies, and can undo', async () => {
    const u = await User.findOne({ username: 'coacha' });
    const w = await Workout.create({ user: u._id, title: 'Chest Day', exercises: [{ name: 'Bench', sets: 3, reps: 10 }] });
    script = [{ call: { name: 'complete_workout', args: { title: 'chest' } } }, { text: 'Done.' }];
    const r = await chat(tok, 'chest day complete kardo');
    expect(r.status).toBe(200);
    expect(r.body.actions[0].title).toBe('Workout completed');
    expect((await Workout.findById(w._id)).completed).toBe(true);
    const n = await request(app).get('/api/notifications').set(auth(tok));
    expect(JSON.stringify(n.body)).toContain('Chest Day');
    const un = await request(app).post('/api/coach/undo').set(auth(tok)).send({ undo: r.body.actions[0].undo });
    expect(un.status).toBe(200);
    expect((await Workout.findById(w._id)).completed).toBe(false);
  });

  test('cannot touch another member\'s workout', async () => {
    const other = await User.findOne({ username: 'coachb' });
    await Workout.create({ user: other._id, title: 'Secret Legs', exercises: [{ name: 'Squat' }] });
    script = [{ call: { name: 'complete_workout', args: { title: 'Secret Legs' } } }, { text: 'Not found.' }];
    const r = await chat(tok, 'secret legs complete');
    expect(r.body.actions).toHaveLength(0);
    expect((await Workout.findOne({ title: 'Secret Legs' })).completed).toBe(false);
  });

  test('logs a meal using the food library for calories', async () => {
    await Food.create({ name: 'Roti', category: 'Rice & meals', quantity: 1, unit: 'piece', calories: 100, protein: 3, carbs: 18, fat: 1 });
    script = [{ call: { name: 'add_meal', args: { meal_type: 'lunch', items: [{ name: 'roti', quantity: 2, calories: 999 }, { name: 'homemade daal', quantity: 1, unit: 'bowl', calories: 180, protein: 9 }] } } }, { text: 'Lunch add ho gaya.' }];
    const r = await chat(tok, 'lunch mein 2 roti aur daal');
    const meal = await Meal.findOne({ date: '2026-12-02', mealType: 'lunch' });
    expect(meal.items[0].calories).toBe(200); // library value x 2, not the model's 999
    expect(meal.totals.calories).toBe(380);
    expect(r.body.actions[0].title).toBe('Lunch logged');
    const un = await request(app).post('/api/coach/undo').set(auth(tok)).send({ undo: r.body.actions[0].undo });
    expect(un.status).toBe(200);
    expect(await Meal.countDocuments({ date: '2026-12-02', mealType: 'lunch' })).toBe(0);
  });

  test('profile changes wait for Save and are validated', async () => {
    script = [{ call: { name: 'update_profile', args: { weight: 72, bio: 'Gym lover' } } }, { text: 'Save dabao.' }];
    const r = await chat(tok, 'mera weight 72 kg hai');
    expect(r.body.pending).toMatchObject({ tool: 'update_profile', title: 'Change your profile?' });
    expect((await User.findOne({ username: 'coacha' })).weight).toBeFalsy();
    const ok = await request(app).post('/api/coach/confirm').set(auth(tok)).send({ tool: 'update_profile', args: r.body.pending.args });
    expect(ok.status).toBe(200);
    expect((await User.findOne({ username: 'coacha' })).weight).toBe(72);
    const bad = await request(app).post('/api/coach/confirm').set(auth(tok)).send({ tool: 'update_profile', args: { weight: 5000 } });
    expect(bad.status).toBe(400);
  });

  test('confirm only runs confirm-tools (no direct deletes or other tools)', async () => {
    for (const tool of ['add_meal', 'complete_workout', 'delete_account', 'update_profile_email']) {
      expect((await request(app).post('/api/coach/confirm').set(auth(tok)).send({ tool, args: {} })).status).toBe(400);
    }
  });

  test('profile update cannot change e-mail or password', async () => {
    const r = await request(app).post('/api/coach/confirm').set(auth(tok)).send({ tool: 'update_profile', args: { email: 'x@y.com', password: 'hacked1', name: 'Coach A' } });
    expect(r.status).toBe(200);
    const u = await User.findOne({ username: 'coacha' }).select('+password');
    expect(u.email).toBe('coacha@t.com');
    expect(await u.matchPassword('secret1')).toBe(true);
  });

  test('water, progress and history tools', async () => {
    script = [{ call: { name: 'add_water', args: { glasses: 3 } } }, { call: { name: 'list_meals', args: { days: 2 } } }, { text: 'ok' }];
    const r = await chat(tok, '3 glass pani');
    expect(r.body.actions[0].rows[0][1]).toBe('3 glasses');
    const w = await request(app).get('/api/water?date=2026-12-02').set(auth(tok));
    expect(w.body.glasses).toBe(3);
    const pr = await request(app).post('/api/coach/confirm').set(auth(tok)).send({ tool: 'add_progress', args: { weight: 71.5, waist: 80 }, date: '2026-12-02' });
    expect(pr.body.action.title).toBe('Progress saved');
    const list = await request(app).get('/api/progress').set(auth(tok));
    expect(list.body.items[0].weight).toBe(71.5);
  });

  test('picks the newest stable flash model by itself, and retries when a model is missing', async () => {
    script = [{ text: 'hi' }];
    await chat(tok, 'salam');
    expect(sent[0].url).toContain('/models/gemini-2.5-flash-lite:generateContent'); // fast lite model preferred
    expect(JSON.parse(sent[0].opts.body).generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
    models = ['gemini-3.1-flash', 'gemini-2.5-flash'];
    _resetModelCache(); sent.length = 0;
    script = [{ status: 404 }, { text: 'ok' }];
    const r = await chat(tok, 'salam');
    expect(r.status).toBe(200);
    expect(sent[0].url).toContain('gemini-3.1-flash');
    expect(sent[1].url).toContain('gemini-3.1-flash');
    models = ['gemini-1.5-flash', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3-flash-preview', 'gemini-2.5-pro'];
  });
  test('does several tools in one step and still answers when the model is slow afterwards', async () => {
    const u = await User.findOne({ username: 'coacha' });
    await Workout.create([{ user: u._id, title: 'Thursday Legs', exercises: [{ name: 'Squat' }] }, { user: u._id, title: 'Friday Back', exercises: [{ name: 'Row' }] }]);
    script = [{ call: { name: 'complete_workout', args: { title: 'Thursday' } } }, { status: 500 }];
    const r = await chat(tok, 'thursday complete');
    expect(r.status).toBe(200); // the workout was ticked, so the member is told instead of getting an error
    expect(r.body.actions[0].title).toBe('Workout completed');
    expect((await Workout.findOne({ title: 'Thursday Legs' })).completed).toBe(true);
  });
  test('if the model says "Save dabao" without calling a tool, it is pushed to call it', async () => {
    script = [{ text: 'Maine entry tayyar kar di, Save dabao!' }, { call: { name: 'add_progress', args: { weight: 83, body_fat: 14.5 } } }, { text: 'Save dabao.' }];
    const r = await chat(tok, 'mera weight ab 83 kg or fat 14.5 ho gya ha');
    expect(r.body.pending).toMatchObject({ tool: 'add_progress' });
    expect(r.body.pending.rows.length).toBeGreaterThan(1);
    expect(sent.length).toBe(3);
  });
  test('a made-up "done" is never shown as if it worked', async () => {
    script = [{ text: 'Ho gaya, save kar diya!' }, { text: 'Haan ho gaya, entry add ho gayi.' }];
    const r = await chat(tok, 'mera weight 83 kg add kardo');
    expect(r.body.pending).toBeNull();
    expect(r.body.reply).toContain('kuch save nahi hua');
  });
  test('GEMINI_MODEL overrides discovery', async () => {
    process.env.GEMINI_MODEL = 'my-model'; script = [{ text: 'hi' }];
    await chat(tok, 'salam');
    expect(sent[0].url).toContain('/models/my-model:');
  });

  test('model errors become friendly messages', async () => {
    script = [{ status: 429 }]; expect((await chat(tok, 'hi')).status).toBe(429);
    script = [{ status: 500 }]; expect((await chat(tok, 'hi')).status).toBe(502);
  });
  test('stops after a few tool rounds', async () => {
    script = Array.from({ length: 8 }, () => ({ call: { name: 'get_overview', args: {} } }));
    const r = await chat(tok, 'loop');
    expect(r.status).toBe(200);
    expect(global.fetch.mock.calls.length).toBeGreaterThan(0);
    expect(sent.length).toBe(5);
  });
});
