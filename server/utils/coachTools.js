// The things the AI Coach is allowed to do for the logged-in member. Every tool works only on req.user's own
// records. Tools marked `confirm` are not run when the model asks: the app shows a Confirm card first.
const Workout = require('../models/Workout');
const Meal = require('../models/Meal');
const Progress = require('../models/Progress');
const Water = require('../models/Water');
const Food = require('../models/Food');
const logger = require('./logger');
const { notify } = require('./notifier');
const { isDate, addDays } = require('./dates');

const num = (v) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? undefined : Number(v));
const r1 = (n) => Math.round(n * 10) / 10;
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pickDate = (v, today) => (isDate(v) ? v : today);
const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

const S = (description) => ({ type: 'STRING', description });
const N = (description) => ({ type: 'NUMBER', description });
const date = S('Date as YYYY-MM-DD. Leave out for today.');

const declarations = [
  { name: 'get_overview', description: "Today's summary: workouts done this week, calories today vs goal, water, weight and goals.", parameters: { type: 'OBJECT', properties: {} } },
  { name: 'list_workouts', description: 'List the member\'s workouts. Use status "pending" to find what is left, "history" for finished workouts of earlier weeks.',
    parameters: { type: 'OBJECT', properties: { status: { type: 'STRING', enum: ['all', 'pending', 'completed', 'history'] }, limit: N('Max items, default 10') } } },
  { name: 'complete_workout', description: 'Mark one of the member\'s workouts as completed (or not completed). Give the workout title as the member said it.',
    parameters: { type: 'OBJECT', properties: { title: S('Workout title or part of it, e.g. "chest"'), completed: { type: 'BOOLEAN', description: 'false to un-tick. Default true.' } }, required: ['title'] } },
  { name: 'create_workout', description: 'Create a new workout with exercises.',
    parameters: { type: 'OBJECT', properties: { title: S('Workout title'), category: { type: 'STRING', enum: ['strength', 'cardio', 'flexibility', 'hiit', 'sports', 'other'] }, day_of_week: { type: 'STRING', enum: DAYS },
      exercises: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: S('Exercise name'), sets: N('Sets'), reps: N('Reps'), weight: N('Weight in kg') }, required: ['name'] } } }, required: ['title', 'exercises'] } },
  { name: 'add_meal', description: 'Log a meal. Calories and macros come from the food library when the food exists there; otherwise give your best estimate for the whole quantity.',
    parameters: { type: 'OBJECT', properties: { meal_type: { type: 'STRING', enum: MEAL_TYPES }, date,
      items: { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: S('Food name, e.g. "roti"'), quantity: N('How many units, default 1'), unit: S('Unit, e.g. piece, bowl, cup'),
        calories: N('Estimated total kcal for this quantity'), protein: N('grams'), carbs: N('grams'), fat: N('grams') }, required: ['name'] } } }, required: ['meal_type', 'items'] } },
  { name: 'list_meals', description: 'Meal history with totals per day.', parameters: { type: 'OBJECT', properties: { date, days: N('How many days back to include, default 1, max 14') } } },
  { name: 'add_water', description: 'Add (or remove, with a negative number) glasses of water for a day.', parameters: { type: 'OBJECT', properties: { glasses: N('Glasses to add, e.g. 2'), date }, required: ['glasses'] } },
  { name: 'add_progress', description: 'Record body progress (weight, body fat, measurements). Needs member confirmation.',
    parameters: { type: 'OBJECT', properties: { weight: N('kg'), body_fat: N('percent'), chest: N('cm'), waist: N('cm'), hips: N('cm'), arms: N('cm'), thighs: N('cm'), notes: S('Optional note'), date } } },
  { name: 'list_progress', description: 'Recent progress records (weight, body fat, measurements).', parameters: { type: 'OBJECT', properties: { limit: N('Default 5, max 20') } } },
  { name: 'get_profile', description: 'The member\'s profile and goals.', parameters: { type: 'OBJECT', properties: {} } },
  { name: 'update_profile', description: 'Change profile fields. Needs member confirmation.',
    parameters: { type: 'OBJECT', properties: { name: S('Full name'), bio: S('Short bio'), age: N('Years'), gender: { type: 'STRING', enum: ['male', 'female', 'other'] }, height: N('cm'), weight: N('kg') } } },
  { name: 'update_goals', description: 'Change daily calorie goal, weekly workout goal or target weight. Needs member confirmation.',
    parameters: { type: 'OBJECT', properties: { daily_calories: N('kcal, 800-10000'), weekly_workouts: N('1-14'), target_weight: N('kg') } } },
];

const CONFIRM = new Set(['add_progress', 'update_profile', 'update_goals']);

const act = (title, rows, undo, extra = {}) => ({ title, rows, undo, ...extra });
const fail = (message) => ({ error: message });

// ---- finding a workout by the words the member used
async function findWorkout(userId, title) {
  const t = String(title || '').trim();
  if (!t) return { error: 'Which workout?' };
  const base = { user: userId, archived: { $ne: true } };
  let list = await Workout.find({ ...base, title: new RegExp(`^${esc(t)}$`, 'i') });
  if (!list.length) list = await Workout.find({ ...base, title: new RegExp(esc(t), 'i') });
  if (!list.length) {
    const words = t.toLowerCase().split(/\s+/).filter((w) => w.length > 2 && !['day', 'workout', 'the'].includes(w));
    if (words.length) list = await Workout.find({ ...base, $or: words.map((w) => ({ title: new RegExp(esc(w), 'i') })) });
  }
  if (!list.length) {
    const some = await Workout.find(base).sort({ createdAt: -1 }).limit(6).select('title');
    return { error: `No workout matches "${t}".`, available: some.map((w) => w.title) };
  }
  if (list.length > 1) {
    const open = list.filter((w) => !w.completed);
    if (open.length === 1) return { workout: open[0] };
    return { error: `More than one workout matches "${t}". Ask which one.`, matches: list.slice(0, 6).map((w) => w.title) };
  }
  return { workout: list[0] };
}

// ---- food library lookup: values in the library are for `quantity` x `unit`
async function fromLibrary(name) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return null;
  return (await Food.findOne({ nameKey: key })) || (await Food.findOne({ aliases: key })) || (await Food.findOne({ nameKey: new RegExp(`^${esc(key)}s?$`) }));
}

const handlers = {
  async get_overview({ user, today }) {
    const dayStartMon = (() => { const d = new Date(`${today}T00:00:00Z`); return addDays(today, -((d.getUTCDay() + 6) % 7)); })();
    const [done, planned, meals, water] = await Promise.all([
      Workout.countDocuments({ user: user._id, archived: { $ne: true }, completed: true }),
      Workout.countDocuments({ user: user._id, archived: { $ne: true } }),
      Meal.find({ user: user._id, date: today }),
      Water.findOne({ user: user._id, date: today }),
    ]);
    const kcal = Math.round(meals.reduce((s, m) => s + (m.totals?.calories || 0), 0));
    return { result: { today, weekStarts: dayStartMon, workoutsDoneThisWeek: done, workoutsPlanned: planned, weeklyWorkoutGoal: user.goals?.weeklyWorkouts ?? 3,
      caloriesToday: kcal, calorieGoal: user.goals?.dailyCalories ?? 2200, waterGlassesToday: water?.glasses || 0, weightKg: user.weight || null, targetWeightKg: user.goals?.targetWeight || null } };
  },

  async list_workouts({ user, args }) {
    const status = args.status || 'all';
    const limit = Math.min(Math.max(num(args.limit) || 10, 1), 30);
    const q = { user: user._id };
    let sort = { createdAt: -1 };
    if (status === 'history') { q.completed = true; q.archived = true; sort = { completedAt: -1 }; }
    else { q.archived = { $ne: true }; if (status === 'pending') q.completed = false; if (status === 'completed') q.completed = true; }
    const items = await Workout.find(q).sort(sort).limit(limit);
    return { result: items.map((w) => ({ title: w.title, category: w.category, day: w.dayOfWeek || null, completed: !!w.completed, exercises: (w.exercises || []).length, completedAt: w.completedAt || null })) };
  },

  async complete_workout({ user, args }) {
    const f = await findWorkout(user._id, args.title);
    if (f.error) return fail(f.error + (f.available ? ` Available: ${f.available.join(', ')}` : '') + (f.matches ? ` Matches: ${f.matches.join(', ')}` : ''));
    const w = f.workout;
    const want = args.completed !== false;
    if (w.completed === want) return { result: { title: w.title, note: want ? 'Already completed' : 'Already not completed' } };
    w.completed = want;
    w.completedAt = want ? new Date() : undefined;
    await w.save();
    logger.activity(user._id, want ? 'WORKOUT_COMPLETED' : 'WORKOUT_UNCOMPLETED', { id: w._id, via: 'coach' });
    if (want && user.settings?.notifications?.goalAlerts !== false) {
      await notify(user._id, { type: 'goal', key: `wc:${w._id}:${w.completedAt.getTime()}`, link: '/workouts', title: 'Workout completed 💪', message: `Great job finishing "${w.title}"!` }).catch(() => {});
    }
    const n = (w.exercises || []).length;
    return { result: { title: w.title, completed: want },
      action: act(want ? 'Workout completed' : 'Workout un-ticked', [[w.title + ` · ${n} exercise${n === 1 ? '' : 's'}`, 'Today']], want ? { kind: 'workout', id: String(w._id) } : null, { notified: want }) };
  },

  async create_workout({ user, args, today }) {
    const exercises = (Array.isArray(args.exercises) ? args.exercises : []).filter((e) => e && String(e.name || '').trim()).slice(0, 30)
      .map((e) => ({ name: String(e.name).trim().slice(0, 80), sets: num(e.sets) ?? 0, reps: num(e.reps) ?? 0, weight: num(e.weight) ?? 0 }));
    if (!exercises.length) return fail('Need at least one exercise.');
    const w = await Workout.create({ user: user._id, title: String(args.title || 'Workout').slice(0, 100), category: args.category || 'strength', dayOfWeek: DAYS.includes(args.day_of_week) ? args.day_of_week : '', exercises, scheduledDate: new Date(`${today}T12:00:00Z`) });
    logger.activity(user._id, 'WORKOUT_CREATED', { id: w._id, via: 'coach' });
    return { result: { title: w.title, exercises: exercises.length }, action: act('Workout created', [[w.title, `${exercises.length} exercises`]], { kind: 'workoutDelete', id: String(w._id) }) };
  },

  async add_meal({ user, args, today }) {
    const type = MEAL_TYPES.includes(args.meal_type) ? args.meal_type : 'snack';
    const src = (Array.isArray(args.items) ? args.items : []).filter((i) => i && String(i.name || '').trim()).slice(0, 15);
    if (!src.length) return fail('No food items given.');
    const items = [];
    for (const i of src) {
      const qty = num(i.quantity) > 0 ? num(i.quantity) : 1;
      const food = await fromLibrary(i.name);
      if (food) {
        const k = qty / (food.quantity || 1);
        items.push({ name: food.name, quantity: qty, unit: food.unit || i.unit || 'serving', calories: r1(food.calories * k), protein: r1(food.protein * k), carbs: r1(food.carbs * k), fat: r1(food.fat * k), library: true });
      } else {
        items.push({ name: String(i.name).trim().slice(0, 100), quantity: qty, unit: String(i.unit || 'serving').slice(0, 20), calories: Math.max(num(i.calories) || 0, 0), protein: Math.max(num(i.protein) || 0, 0), carbs: Math.max(num(i.carbs) || 0, 0), fat: Math.max(num(i.fat) || 0, 0), library: false });
      }
    }
    const meal = await Meal.create({ user: user._id, date: pickDate(args.date, today), mealType: type, items: items.map(({ library, ...rest }) => rest) });
    logger.activity(user._id, 'MEAL_CREATED', { id: meal._id, via: 'coach' });
    const rows = items.map((i) => [`${i.name} × ${i.quantity}${i.unit && i.unit !== 'serving' ? ' ' + i.unit : ''}`, `${Math.round(i.calories)} kcal${i.library ? '' : ' (est.)'}`]);
    rows.push(['Total', `${Math.round(meal.totals.calories)} kcal · ${Math.round(meal.totals.protein)} g protein`, true]);
    return { result: { mealType: type, date: meal.date, items: items.map((i) => ({ name: i.name, quantity: i.quantity, calories: i.calories, fromLibrary: i.library })), totals: meal.totals },
      action: act(`${type[0].toUpperCase()}${type.slice(1)} logged`, rows, { kind: 'meal', id: String(meal._id) }) };
  },

  async list_meals({ user, args, today }) {
    const end = pickDate(args.date, today);
    const days = Math.min(Math.max(Math.floor(num(args.days) || 1), 1), 14);
    const meals = await Meal.find({ user: user._id, date: { $gte: addDays(end, -(days - 1)), $lte: end } }).sort({ date: -1, createdAt: 1 });
    const byDay = {};
    meals.forEach((m) => {
      const d = (byDay[m.date] = byDay[m.date] || { date: m.date, meals: [], totalCalories: 0 });
      d.meals.push({ type: m.mealType, items: m.items.map((i) => `${i.name} x${i.quantity}`).join(', '), calories: Math.round(m.totals?.calories || 0) });
      d.totalCalories += Math.round(m.totals?.calories || 0);
    });
    return { result: { calorieGoal: user.goals?.dailyCalories ?? 2200, days: Object.values(byDay) } };
  },

  async add_water({ user, args, today }) {
    const delta = Math.trunc(num(args.glasses) ?? 0);
    if (!delta || Math.abs(delta) > 20) return fail('Give a number of glasses between 1 and 20.');
    const d = pickDate(args.date, today);
    const cur = (await Water.findOne({ user: user._id, date: d }))?.glasses || 0;
    const next = Math.min(Math.max(cur + delta, 0), 40);
    await Water.findOneAndUpdate({ user: user._id, date: d }, { glasses: next }, { upsert: true, new: true, setDefaultsOnInsert: true });
    return { result: { date: d, glasses: next }, action: act('Water updated', [[d === today ? 'Today' : d, `${next} glass${next === 1 ? '' : 'es'}`]], { kind: 'water', date: d, delta: next - cur }) };
  },

  async add_progress({ user, args, today }) {
    const m = {};
    [['chest', 'chest'], ['waist', 'waist'], ['hips', 'hips'], ['arms', 'arms'], ['thighs', 'thighs']].forEach(([k, a]) => { const v = num(args[a]); if (v !== undefined) m[k] = v; });
    const data = { user: user._id, date: pickDate(args.date, today), weight: num(args.weight), bodyFat: num(args.body_fat), measurements: m, notes: String(args.notes || '').slice(0, 300), performance: [] };
    if (data.weight === undefined && data.bodyFat === undefined && !Object.keys(m).length) return fail('Give at least one value (weight, body fat or a measurement).');
    const p = await Progress.create(data);
    logger.activity(user._id, 'PROGRESS_CREATED', { id: p._id, via: 'coach' });
    const rows = [];
    if (p.weight !== undefined) rows.push(['Weight', `${p.weight} kg`]);
    if (p.bodyFat !== undefined) rows.push(['Body fat', `${p.bodyFat} %`]);
    Object.entries(p.measurements?.toObject?.() || p.measurements || {}).forEach(([k, v]) => rows.push([k[0].toUpperCase() + k.slice(1), `${v} cm`]));
    return { result: { saved: true, date: p.date }, action: act('Progress saved', rows, { kind: 'progress', id: String(p._id) }) };
  },

  async list_progress({ user, args }) {
    const limit = Math.min(Math.max(Math.floor(num(args.limit) || 5), 1), 20);
    const items = await Progress.find({ user: user._id }).sort({ date: -1, createdAt: -1 }).limit(limit);
    return { result: items.map((p) => ({ date: p.date, weight: p.weight ?? null, bodyFat: p.bodyFat ?? null, measurements: p.measurements || {} })) };
  },

  async get_profile({ user }) {
    return { result: { name: user.name, username: user.username, bio: user.bio, age: user.age ?? null, gender: user.gender || null, heightCm: user.height || null, weightKg: user.weight || null,
      goals: { dailyCalories: user.goals?.dailyCalories, weeklyWorkouts: user.goals?.weeklyWorkouts, targetWeightKg: user.goals?.targetWeight ?? null } } };
  },

  async update_profile({ user, args }) {
    const rows = [];
    const set = (field, v, label, unit = '') => { user[field] = v; rows.push([label, `${v}${unit}`]); };
    if (String(args.name || '').trim()) set('name', String(args.name).trim().slice(0, 80), 'Name');
    if (args.bio !== undefined && args.bio !== null) set('bio', String(args.bio).slice(0, 300), 'Bio');
    const age = num(args.age); if (age !== undefined) { if (age < 5 || age > 120) return fail('Age must be between 5 and 120.'); set('age', age, 'Age'); }
    if (['male', 'female', 'other'].includes(args.gender)) set('gender', args.gender, 'Gender');
    const h = num(args.height); if (h !== undefined) { if (h <= 0 || h > 300) return fail('Height must be in cm (1-300).'); set('height', h, 'Height', ' cm'); }
    const w = num(args.weight); if (w !== undefined) { if (w < 20 || w > 500) return fail('Weight must be in kg (20-500).'); set('weight', w, 'Weight', ' kg'); }
    if (!rows.length) return fail('Nothing to change.');
    await user.save();
    logger.activity(user._id, 'PROFILE_UPDATED', { via: 'coach' });
    return { result: { updated: rows.map((r) => r[0]) }, action: act('Profile updated', rows, null) };
  },

  async update_goals({ user, args }) {
    const rows = [];
    const dc = num(args.daily_calories), ww = num(args.weekly_workouts), tw = num(args.target_weight);
    if (dc !== undefined) { if (dc < 800 || dc > 10000) return fail('Daily calories must be 800-10000.'); user.goals.dailyCalories = dc; rows.push(['Daily calories', `${dc} kcal`]); }
    if (ww !== undefined) { if (ww < 1 || ww > 14) return fail('Weekly workouts must be 1-14.'); user.goals.weeklyWorkouts = ww; rows.push(['Weekly workouts', String(ww)]); }
    if (tw !== undefined) { if (tw < 20 || tw > 500) return fail('Target weight must be 20-500 kg.'); user.goals.targetWeight = tw; rows.push(['Target weight', `${tw} kg`]); }
    if (!rows.length) return fail('Nothing to change.');
    await user.save();
    logger.activity(user._id, 'GOALS_UPDATED', { via: 'coach' });
    return { result: { updated: rows.map((r) => r[0]) }, action: act('Goals updated', rows, null) };
  },
};

// A short human summary shown on the Confirm card (nothing is saved yet)
function describePending(name, a) {
  const rows = [];
  const add = (l, v) => { if (v !== undefined && v !== null && v !== '') rows.push([l, String(v)]); };
  if (name === 'add_progress') { add('Weight', a.weight !== undefined ? `${a.weight} kg` : undefined); add('Body fat', a.body_fat !== undefined ? `${a.body_fat} %` : undefined);
    ['chest', 'waist', 'hips', 'arms', 'thighs'].forEach((k) => add(k[0].toUpperCase() + k.slice(1), a[k] !== undefined ? `${a[k]} cm` : undefined)); add('Date', a.date || 'Today'); return { title: 'Save progress?', rows }; }
  if (name === 'update_profile') { add('Name', a.name); add('Bio', a.bio); add('Age', a.age); add('Gender', a.gender); add('Height', a.height !== undefined ? `${a.height} cm` : undefined); add('Weight', a.weight !== undefined ? `${a.weight} kg` : undefined); return { title: 'Change your profile?', rows }; }
  add('Daily calories', a.daily_calories !== undefined ? `${a.daily_calories} kcal` : undefined); add('Weekly workouts', a.weekly_workouts); add('Target weight', a.target_weight !== undefined ? `${a.target_weight} kg` : undefined);
  return { title: 'Change your goals?', rows };
}

async function run(name, args, ctx) {
  const h = handlers[name];
  if (!h) return fail(`Unknown tool ${name}`);
  try { return await h({ user: ctx.user, today: ctx.today, args: args && typeof args === 'object' ? args : {} }); }
  catch (e) { return fail(e.name === 'ValidationError' ? Object.values(e.errors).map((x) => x.message).join('; ') : 'Could not do that.'); }
}

// Undo only what the coach created or changed in this chat
async function undo(user, u) {
  if (!u || typeof u !== 'object') return false;
  const id = String(u.id || '');
  if (u.kind === 'workout') { const w = await Workout.findOne({ _id: id, user: user._id }); if (!w) return false; w.completed = false; w.completedAt = undefined; await w.save(); return true; }
  if (u.kind === 'workoutDelete') return !!(await Workout.findOneAndDelete({ _id: id, user: user._id }));
  if (u.kind === 'meal') return !!(await Meal.findOneAndDelete({ _id: id, user: user._id }));
  if (u.kind === 'progress') return !!(await Progress.findOneAndDelete({ _id: id, user: user._id }));
  if (u.kind === 'water' && isDate(u.date) && Number.isInteger(u.delta)) {
    const cur = (await Water.findOne({ user: user._id, date: u.date }))?.glasses || 0;
    await Water.findOneAndUpdate({ user: user._id, date: u.date }, { glasses: Math.min(Math.max(cur - u.delta, 0), 40) }, { upsert: true });
    return true;
  }
  return false;
}

module.exports = { declarations, CONFIRM, run, undo, describePending };
