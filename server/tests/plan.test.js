process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret';
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const { computePlan, validatePlanInput } = require('../utils/planner');

const base = { gender: 'male', age: 25, height: 175, weight: 75, targetWeight: 70, activity: 'moderate', pace: 'steady', daysPerWeek: 4, experience: 'intermediate', place: 'gym' };

describe('planner (pure maths)', () => {
  test('BMR / maintenance / intake for a 25y male 75kg 175cm losing weight', () => {
    const r = computePlan(base);
    expect(r.bmr).toBe(1724);
    expect(r.maintenance).toBe(2672);
    expect(r.goal).toBe('lose');
    expect(r.intake).toBe(2287); // maintenance - 70% of the 550 kcal daily change
    expect(r.change).toMatchObject({ foodCut: 385, extraBurn: 165, ratePerWeek: 0.5, weeks: 10 });
    expect(r.burn.weeklyExtra).toBe(1155);
  });
  test('macros add up to the calorie target', () => {
    const { intake, macros } = computePlan(base);
    const kcal = macros.protein * 4 + macros.carbs * 4 + macros.fat * 9;
    expect(Math.abs(kcal - intake)).toBeLessThan(15);
    expect(macros.protein).toBe(150); // 2 g per kg while losing
  });
  test('gain gives a surplus, maintain gives maintenance', () => {
    const g = computePlan({ ...base, weight: 60, targetWeight: 66 });
    expect(g.goal).toBe('gain');
    expect(g.intake).toBeGreaterThan(g.maintenance);
    const m = computePlan({ ...base, targetWeight: 75.3 });
    expect(m.goal).toBe('maintain');
    expect(m.intake).toBe(m.maintenance);
  });
  test('calorie floor protects small / sedentary people', () => {
    const r = computePlan({ ...base, gender: 'female', age: 30, height: 160, weight: 55, targetWeight: 50, activity: 'sedentary', pace: 'fast', daysPerWeek: 3, experience: 'beginner', place: 'home' });
    expect(r.intake).toBeGreaterThanOrEqual(1200);
    expect(r.warnings.length).toBeGreaterThan(0);
    expect(r.burn.extraWalkMinutes).toBeGreaterThan(0);
  });
  test('under 18 never gets a deficit; underweight target is corrected; beginners capped at 4 days', () => {
    const y = computePlan({ ...base, age: 16 });
    expect(y.goal).toBe('maintain');
    expect(y.intake).toBe(y.maintenance);
    const u = computePlan({ ...base, targetWeight: 45 });
    expect(u.targetWeight).toBeGreaterThan(56);
    expect(u.warnings.length).toBe(1);
    const b = computePlan({ ...base, experience: 'beginner', daysPerWeek: 6 });
    expect(b.schedule.filter((d) => d.type === 'strength').length).toBeLessThanOrEqual(4);
  });
  test('weekly schedule: 7 days, Monday..Sunday, strength day count matches, at least one rest day', () => {
    for (const place of ['gym', 'home']) for (const d of [3, 4, 5, 6]) {
      const r = computePlan({ ...base, daysPerWeek: d, place });
      expect(r.schedule.map((x) => x.day)).toEqual(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']);
      expect(r.schedule.filter((x) => x.type === 'strength').length).toBe(d);
      expect(r.schedule.some((x) => x.type === 'rest')).toBe(true);
      r.schedule.filter((x) => x.type !== 'rest').forEach((x) => expect(x.exercises.length).toBeGreaterThan(0));
    }
  });
  test('validation rejects bad input', () => {
    expect(validatePlanInput({ ...base, age: 5 }).error).toMatch(/Age/);
    expect(validatePlanInput({ ...base, height: 50 }).error).toMatch(/Height/);
    expect(validatePlanInput({ ...base, gender: 'x' }).error).toMatch(/gender/i);
    expect(validatePlanInput({ ...base, daysPerWeek: 7 }).error).toMatch(/days/i);
    expect(validatePlanInput(base).value).toBeTruthy();
  });
});

describe('plan API', () => {
  let mongod, t1, t2;
  const auth = (t) => ({ Authorization: `Bearer ${t}` });
  beforeAll(async () => {
    if (process.env.TEST_MONGO_URI) { await mongoose.connect(process.env.TEST_MONGO_URI); await mongoose.connection.dropDatabase(); }
    else { mongod = await MongoMemoryServer.create(); await mongoose.connect(mongod.getUri()); }
    const mk = (u) => request(app).post('/api/auth/register').field({ name: u, username: u, email: `${u}@t.com`, password: 'secret1', consent: 'true' });
    t1 = (await mk('pia')).body.token; t2 = (await mk('raj')).body.token;
  });
  afterAll(async () => { await mongoose.disconnect(); if (mongod) await mongod.stop(); });

  test('empty before saving, needs login', async () => {
    expect((await request(app).get('/api/plan').set(auth(t1))).body).toEqual({ inputs: null, result: null });
    expect((await request(app).get('/api/plan')).status).toBe(401);
  });
  test('save returns the plan; GET returns the same; invalid is rejected', async () => {
    const bad = await request(app).put('/api/plan').set(auth(t1)).send({ ...base, weight: 5 });
    expect(bad.status).toBe(400);
    const r = await request(app).put('/api/plan').set(auth(t1)).send(base);
    expect(r.status).toBe(200);
    expect(r.body.result.intake).toBe(2287);
    const g = await request(app).get('/api/plan').set(auth(t1));
    expect(g.body.result.intake).toBe(2287);
    expect(g.body.inputs.targetWeight).toBe(70);
    expect((await request(app).get('/api/plan').set(auth(t2))).body.result).toBeNull(); // other user unaffected
  });
  test('apply-goals copies calories, target weight and sessions into goals', async () => {
    const r = await request(app).post('/api/plan/apply-goals').set(auth(t1));
    expect(r.status).toBe(200);
    expect(r.body.user.goals).toEqual({ dailyCalories: 2287, targetWeight: 70, weeklyWorkouts: 6 });
    expect((await request(app).post('/api/plan/apply-goals').set(auth(t2))).status).toBe(400);
  });
  test('create-workouts makes real workouts, and re-running does not duplicate', async () => {
    const a = await request(app).post('/api/plan/create-workouts').set(auth(t1));
    expect(a.body.created).toBe(6);
    await request(app).post('/api/plan/create-workouts').set(auth(t1));
    const list = await request(app).get('/api/workouts?limit=50').set(auth(t1));
    expect(list.body.total).toBe(6);
    expect(list.body.items[0].tags).toContain('plan');
    expect(list.body.items.map((w) => w.dayOfWeek).sort()).toEqual(['friday', 'monday', 'saturday', 'thursday', 'tuesday', 'wednesday']);
  });
});
