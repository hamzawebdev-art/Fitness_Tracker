// Fills ONE account with realistic history (meals, completed workouts, weekly progress) from a start date until today,
// so every chart in the app looks alive. Useful for demos and screenshots.
//
//   node scripts/seedHistory.js sheikh_hadi                  -> Aug 1 (this year) until today
//   node scripts/seedHistory.js sheikh_hadi --from 2026-08-01
//   node scripts/seedHistory.js sheikh_hadi --dry            -> only shows how much would be added
//   node scripts/seedHistory.js sheikh_hadi --keep-created   -> do not move the "joined" date back
//   node scripts/seedHistory.js sheikh_hadi --no-workouts    -> add meals and progress only
//   node scripts/seedHistory.js sheikh_hadi --clear-workouts -> remove ONLY the demo workouts (keeps demo meals and progress)
//   node scripts/seedHistory.js sheikh_hadi --progress-only  -> add ONLY the weekly weight history (meals already there)
//   node scripts/seedHistory.js sheikh_hadi --progress-only --every 14 --to 2026-11-21 --end-weight 59  -> entries every 14 days, start = profile weight
//   Extra: --calories 2460 (daily goal, days stay below it) | --all-days (workout every day of the week) | --measurements (chest/waist/hips/arms/thighs in every progress entry)
//   node scripts/seedHistory.js sheikh_hadi --week-plan  -> ONLY the 7-day workout plan of this week (Mon-Sun); past days completed
//   node scripts/seedHistory.js sheikh_hadi --workouts-only --all-days -> ONLY past-week workout history (current plan cards, meals, progress untouched)
//   node scripts/seedHistory.js sheikh_hadi --clear-progress -> remove ONLY demo progress entries
//   node scripts/seedHistory.js sheikh_hadi --clear          -> remove everything this script added
//
// Everything added is flagged with a hidden seed:true (notes stay empty), so --clear never touches entries you made yourself.
// Your own Progress entries are never changed; weekly demo entries are placed between them.
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Meal = require('../models/Meal');
const Workout = require('../models/Workout');
const Progress = require('../models/Progress');

const TAG = 'Demo'; // legacy marker (older runs); new rows carry a hidden seed:true flag and an empty note
const DEMO = { $or: [{ seed: true }, { notes: TAG }] };
const args = process.argv.slice(2);
const who = (args.find((a) => !a.startsWith('--')) || '').toLowerCase();
const flag = (f) => args.includes(f);
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };

// small deterministic random generator, so running twice gives the same history
function rng(seed) { let a = 0; for (const c of seed) a = (a * 31 + c.charCodeAt(0)) >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pad = (n) => String(n).padStart(2, '0');
const ds = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const DOW = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

// [name, unit, kcal, protein, carbs, fat] for ONE unit
const F = {
  breakfast: [
    [['Omelette (2 eggs)', 'serving', 190, 13, 1, 15], ['Paratha', 'pc', 260, 5, 34, 11], ['Tea with milk & sugar', 'cup', 60, 1.5, 9, 2]],
    [['Oats with milk', 'bowl', 280, 11, 44, 7], ['Banana', 'pc', 105, 1.3, 27, 0.4], ['Almonds', '30 g', 175, 6, 6, 15]],
    [['Boiled eggs', 'pc', 78, 6, 0.6, 5], ['Roti / Chapati', 'pc', 100, 3, 18, 2], ['Chai', 'cup', 60, 1.5, 9, 2]],
    [['Halwa puri', 'plate', 520, 9, 62, 26], ['Chai', 'cup', 60, 1.5, 9, 2]],
  ],
  lunch: [
    [['Chicken biryani', 'plate', 480, 24, 58, 15], ['Salad (mixed)', 'bowl', 60, 2, 10, 1], ['Yogurt (plain)', 'cup', 150, 8.5, 11, 8]],
    [['Chicken karahi', 'serving', 380, 30, 8, 25], ['Roti / Chapati', 'pc', 100, 3, 18, 2], ['Salad (mixed)', 'bowl', 60, 2, 10, 1]],
    [['Daal (cooked)', 'cup', 230, 18, 40, 1], ['Rice (cooked)', 'cup', 205, 4, 45, 0.4], ['Yogurt (plain)', 'cup', 150, 8.5, 11, 8]],
    [['Beef pulao', 'plate', 520, 26, 60, 18], ['Raita', 'bowl', 90, 4, 7, 5]],
    [['Grilled chicken sandwich', 'pc', 420, 32, 38, 14], ['Apple', 'pc', 95, 0.5, 25, 0.3]],
  ],
  dinner: [
    [['Chicken breast (grilled)', '100 g', 165, 31, 0, 3.6], ['Roti / Chapati', 'pc', 100, 3, 18, 2], ['Vegetable curry', 'cup', 150, 4, 18, 7]],
    [['Fish fry', 'serving', 320, 28, 12, 18], ['Rice (cooked)', 'cup', 205, 4, 45, 0.4], ['Salad (mixed)', 'bowl', 60, 2, 10, 1]],
    [['Daal (cooked)', 'cup', 230, 18, 40, 1], ['Roti / Chapati', 'pc', 100, 3, 18, 2], ['Mixed vegetables', 'cup', 110, 4, 16, 3]],
    [['Chicken tikka', 'serving', 300, 34, 6, 15], ['Naan', 'pc', 260, 8, 45, 5], ['Raita', 'bowl', 90, 4, 7, 5]],
    [['Egg curry', 'serving', 280, 16, 10, 20], ['Roti / Chapati', 'pc', 100, 3, 18, 2], ['Salad (mixed)', 'bowl', 60, 2, 10, 1]],
  ],
  snack: [
    [['Banana', 'pc', 105, 1.3, 27, 0.4], ['Almonds', '30 g', 175, 6, 6, 15]],
    [['Protein shake', 'glass', 160, 24, 6, 3]],
    [['Apple', 'pc', 95, 0.5, 25, 0.3], ['Peanut butter', 'tbsp', 95, 4, 3, 8]],
    [['Dates', 'pc', 66, 0.4, 18, 0.1], ['Milk', 'glass', 120, 8, 12, 5]],
  ],
};
const SUNDAY = ['Full Body & Mobility', 'strength', ['fullbody', 'recovery'], 0.9, [['Goblet Squat', 3, 12, 16, 0.5, 32], ['Push-ups', 3, 15, 0, 0, 0], ['Plank', 3, 1, 0, 0, 0, '45 second hold'], ['Easy Cycling', 1, 1, 0, 0, 0, '30 minutes']]];
const SPLIT = [ // [title, category, tags, probability, exercises [name, sets, reps, startKg, kgPerWeek, cap]] indexed by weekday
  null,
  ['Chest & Triceps', 'strength', ['push', 'gym'], 0.85, [['Bench Press', 4, 8, 40, 1.25, 85], ['Incline Dumbbell Press', 3, 10, 14, 0.5, 30], ['Chest Fly', 3, 12, 10, 0.25, 20], ['Tricep Pushdown', 3, 12, 15, 0.5, 35]]],
  ['Back & Biceps', 'strength', ['pull', 'gym'], 0.85, [['Deadlift', 4, 6, 60, 2, 130], ['Lat Pulldown', 4, 10, 35, 0.75, 65], ['Seated Cable Row', 3, 12, 30, 0.75, 60], ['Barbell Curl', 3, 10, 15, 0.5, 35]]],
  ['Legs', 'strength', ['legs', 'gym'], 0.6, [['Squat', 4, 8, 50, 1.5, 110], ['Leg Press', 3, 12, 80, 2.5, 200], ['Leg Curl', 3, 12, 25, 0.5, 50], ['Calf Raise', 4, 15, 30, 0.5, 60]]],
  ['Shoulders & Abs', 'strength', ['shoulders', 'abs'], 0.8, [['Overhead Press', 4, 8, 25, 0.75, 55], ['Lateral Raise', 3, 15, 5, 0.2, 14], ['Face Pull', 3, 15, 15, 0.4, 30]]],
  ['Cardio & HIIT', 'hiit', ['cardio', 'hiit'], 0.8, [['Treadmill Run', 1, 1, 0, 0, 0, '5 km, 30 minutes'], ['Burpees', 4, 12, 0, 0, 0], ['Jump Rope', 4, 1, 0, 0, 0, '1 minute rounds']]],
  ['Yoga & Mobility', 'flexibility', ['yoga', 'recovery'], 0.4, [['Sun Salutation', 3, 10, 0, 0, 0], ['Hamstring Stretch', 3, 1, 0, 0, 0, '45 second hold']]],
];

(async () => {
  if (!who) { console.log('Usage: node scripts/seedHistory.js <username or email> [--from YYYY-MM-DD] [--dry] [--clear] [--keep-created]'); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOne({ $or: [{ username: who }, { email: who }] });
  if (!user) { console.log(`No user "${who}" found. Check the username in the Admin panel.`); await mongoose.disconnect(); process.exit(1); }
  const uid = user._id;

  if (flag('--clear-workouts')) {
    const b = await Workout.collection.deleteMany({ user: uid, ...DEMO });
    console.log(`Removed ${b.deletedCount} demo workouts. Your own workouts, demo meals and progress are untouched.`);
    await mongoose.disconnect(); return;
  }
  if (flag('--clear-progress')) {
    const c = await Progress.collection.deleteMany({ user: uid, ...DEMO });
    console.log(`Removed ${c.deletedCount} demo progress entries. Meals, workouts and your own entries are untouched.`);
    await mongoose.disconnect(); return;
  }
  if (flag('--clear')) {
    const a = await Meal.collection.deleteMany({ user: uid, ...DEMO }); const b = await Workout.collection.deleteMany({ user: uid, ...DEMO }); const c = await Progress.collection.deleteMany({ user: uid, ...DEMO });
    console.log(`Removed ${a.deletedCount} meals, ${b.deletedCount} workouts, ${c.deletedCount} progress entries (only the "Demo" ones).`);
    await mongoose.disconnect(); return;
  }
  const plan = flag('--week-plan'); // only the 7-day workout plan of the current week (Mon-Sun)
  if (plan && await Workout.collection.countDocuments({ user: uid, ...DEMO })) { console.log('Demo workouts already exist for this user. Run: node scripts/seedHistory.js ' + who + ' --clear-workouts   first, then run again.'); await mongoose.disconnect(); process.exit(1); }
  const wonly = flag('--workouts-only'); // past-week workout history only (your current plan cards, meals and progress stay as they are)
  if (wonly && await Workout.collection.countDocuments({ user: uid, archived: true, ...DEMO })) { console.log('Demo workout history already exists for this user. Run: node scripts/seedHistory.js ' + who + ' --clear-workouts   first, then run again.'); await mongoose.disconnect(); process.exit(1); }
  const only = flag('--progress-only') || plan;
  if (only && !plan && await Progress.collection.countDocuments({ user: uid, ...DEMO })) { console.log('Demo progress already exists for this user. Run with --clear first (this also removes demo meals), then run again.'); await mongoose.disconnect(); process.exit(1); }
  if (!only && !wonly && await Meal.collection.countDocuments({ user: uid, ...DEMO })) { console.log('Demo history already exists for this user. Run with --clear first, then run again.'); await mongoose.disconnect(); process.exit(1); }

  const now = new Date();
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const start = parse(opt('--from') || `${now.getFullYear()}-08-01`);
  if (start > today) { console.log('--from is in the future.'); process.exit(1); }
  const rand = rng(user.username);
  const pick = (a) => a[Math.floor(rand() * a.length)];

  // ---------- meals ----------
  const meals = []; const kcalGoal = parseInt(opt('--calories') || '', 10) || user.goals?.dailyCalories || 2200;
  for (let d = new Date(start); d <= today; d = new Date(d.getTime() + 864e5)) {
    const date = ds(d); const weekend = [0, 5].includes(d.getUTCDay());
    if (rand() < 0.04) continue; // a day with nothing logged
    const types = [['breakfast', 0.88], ['lunch', 0.95], ['dinner', 0.95], ['snack', 0.6]];
    const day = kcalGoal * (0.78 + rand() * 0.17 + (weekend ? 0.02 : 0)); // 0.78 - 0.97 x goal: balanced, never reaches the goal
    const chosen = types.filter(([, p]) => rand() < p).map(([t]) => t);
    if (!chosen.length) continue;
    const share = { breakfast: 0.24, lunch: 0.36, dinner: 0.32, snack: 0.1 };
    const sum = chosen.reduce((s, t) => s + share[t], 0);
    for (const t of chosen) {
      const combo = pick(F[t]); const base = combo.reduce((s, i) => s + i[2], 0);
      const f = Math.min(1.6, Math.max(0.5, (day * share[t]) / sum / base)); // scale quantities to hit the day's target
      const items = combo.map(([name, unit, kcal, p, c, fat]) => { const q = Math.max(0.5, Math.round(f * 2) / 2); return { name, unit, quantity: q, calories: Math.round(kcal * q), protein: Math.round(p * q * 10) / 10, carbs: Math.round(c * q * 10) / 10, fat: Math.round(fat * q * 10) / 10 }; });
      const totals = items.reduce((s, i) => ({ calories: s.calories + i.calories, protein: s.protein + i.protein, carbs: s.carbs + i.carbs, fat: s.fat + i.fat }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
      Object.keys(totals).forEach((k) => { totals[k] = Math.round(totals[k] * 10) / 10; });
      meals.push({ user: uid, date, mealType: t, items, notes: '', seed: true, totals, createdAt: new Date(d.getTime() + 12 * 36e5), updatedAt: new Date(d.getTime() + 12 * 36e5) });
    }
  }

  // safety: no day may reach the calorie goal (rounding of quantities can push a day over)
  const byDay = {}; meals.forEach((m) => { (byDay[m.date] = byDay[m.date] || []).push(m); });
  Object.values(byDay).forEach((list) => {
    const tot = () => list.reduce((s, m) => s + m.totals.calories, 0);
    while (tot() >= kcalGoal * 0.985 && list.length > 1) { const i = meals.indexOf(list.sort((a, b) => b.totals.calories - a.totals.calories)[0]); if (i >= 0) meals.splice(i, 1); list.shift(); }
  });

  // ---------- workouts (completed, weights grow week by week) ----------
  const workouts = [];
  for (let d = new Date(start); !flag('--no-workouts') && d <= today; d = new Date(d.getTime() + 864e5)) {
    const all = flag('--all-days'); // a workout on every day of the week (Sunday = full body & mobility)
    const tpl = SPLIT[d.getUTCDay()] || (all ? SUNDAY : null); if (!tpl || rand() > (all ? Math.max(tpl[3], 0.92) : tpl[3])) continue;
    if (all && ds(d) === ds(today)) continue; // today is still to be done
    const week = Math.floor((d - start) / (7 * 864e5)); const when = new Date(d.getTime() + 12 * 36e5);
    workouts.push({
      user: uid, title: tpl[0], category: tpl[1], tags: tpl[2], notes: '', seed: true, dayOfWeek: DOW[d.getUTCDay()], completed: true, completedAt: when, scheduledDate: when, createdAt: when, updatedAt: when,
      exercises: tpl[4].map(([name, sets, reps, w0, inc, cap, note]) => ({ name, sets, reps, weight: w0 ? Math.round(Math.min(cap, w0 + inc * week + (rand() - 0.5) * inc) * 4) / 4 : 0, notes: note || '' })),
    });
  }

  // ---------- weekly plan: the app keeps ONE workout per weekday and un-ticks them every Monday ----------
  // Past weeks are stored as hidden history copies (archived), this week's days are the real plan cards.
  if (workouts.length || flag('--all-days')) {
    if (!flag('--no-workouts')) {
      const dowToday = today.getUTCDay(); const monday = new Date(today.getTime() - ((dowToday + 6) % 7) * 864e5);
      const mondayS = ds(monday); const thisWeek = new Map();
      if (wonly) { for (let i = workouts.length - 1; i >= 0; i--) { if (ds(workouts[i].scheduledDate) >= mondayS) workouts.splice(i, 1); else workouts[i].archived = true; } }
      else workouts.forEach((w) => { if (ds(w.scheduledDate) >= mondayS) thisWeek.set(ds(w.scheduledDate), w); else w.archived = true; });
      for (let i = 0; i < 7 && !wonly; i++) {
        const day = new Date(monday.getTime() + i * 864e5); const key = ds(day);
        if (thisWeek.has(key)) { thisWeek.get(key).archived = false; continue; }
        const tpl = SPLIT[day.getUTCDay()] || (flag('--all-days') ? SUNDAY : null); if (!tpl) continue;
        const week = Math.floor((day - start) / (7 * 864e5)); const at = new Date(day.getTime() + 12 * 36e5);
        workouts.push({ user: uid, title: tpl[0], category: tpl[1], tags: tpl[2], notes: '', seed: true, archived: false, dayOfWeek: DOW[day.getUTCDay()], completed: false, scheduledDate: at, createdAt: at, updatedAt: at,
          exercises: tpl[4].map(([name, sets, reps, w0, inc, cap, note]) => ({ name, sets, reps, weight: w0 ? Math.round(Math.min(cap, w0 + inc * week) * 4) / 4 : 0, notes: note || '' })) });
      }
    }
  }

  // ---------- weekly progress, interpolated between YOUR real entries ----------
  const real = await Progress.collection.find({ user: uid, notes: { $ne: TAG }, seed: { $ne: true } }).sort({ date: 1 }).toArray();
  const progress = [];
  if (real.length < 2 && user.weight) {
    // No real weigh-ins: build a believable trend that ENDS at the weight in the profile and moves
    // toward the target weight (gain ~0.3 kg/week, loss ~0.4 kg/week). Override with --start-weight.
    const end = Number.isFinite(parseFloat(opt('--end-weight'))) ? parseFloat(opt('--end-weight')) : user.weight; const target = user.goals?.targetWeight || end;
    const every = parseInt(opt('--every') || '7', 10) || 7;          // days between entries
    const last = opt('--to') ? parse(opt('--to')) : today;             // date of the final entry
    const endW = parseFloat(opt('--end-weight'));                      // weight on the final date
    const dates = []; for (let d = new Date(start); d <= last; d = new Date(d.getTime() + every * 864e5)) dates.push(new Date(d));
    if (dates[dates.length - 1] < last) dates.push(new Date(last));
    const n = dates.length; const gain = target > end; const lose = target < end;
    const given = parseFloat(opt('--start-weight'));
    const first = Number.isFinite(given) ? given : (Number.isFinite(parseFloat(opt('--end-weight'))) && end !== user.weight) ? user.weight : Math.round((end + (gain ? -1 : lose ? 1 : 0) * Math.min(0.35 * (n - 1) * (gain ? 0.9 : 1.1), 7)) * 10) / 10;
    dates.forEach((d, i) => {
      const k = n > 1 ? i / (n - 1) : 1;
      const eased = k + 0.04 * Math.sin(k * Math.PI * 2); // slight wobble, still monotonic overall
      const noise = i === 0 || i === n - 1 ? 0 : (rand() - 0.5) * 0.5;
      const w = Math.round((first + (end - first) * eased + noise) * 10) / 10;
      let m = {};
      if (flag('--measurements')) { // cm; change with weight: waist moves most, then hips, chest, thighs, arms
        const sc = Math.sqrt(end / 90); const dw = w - end; const r1 = (x) => Math.round(x * 10) / 10;
        m = { chest: r1(104 * sc + 0.4 * dw), waist: r1(98 * sc + 1.0 * dw), hips: r1(106 * sc + 0.6 * dw), arms: r1(36 * sc + 0.15 * dw), thighs: r1(61 * sc + 0.3 * dw) };
      }
      progress.push({ user: uid, date: ds(d), weight: w, measurements: m, performance: [], notes: '', seed: true });
    });
    console.log(`Weight trend: ${first} kg on ${ds(dates[0])} to ${end} kg on ${ds(dates[n - 1])} (profile weight ${end} kg, target ${target} kg).`);
  }
  if (real.length >= 2) {
    const have = new Set(real.map((r) => r.date));
    const t = (s) => parse(s).getTime();
    const lerp = (a, b, k) => (a == null || b == null ? null : Math.round((a + (b - a) * k) * 10) / 10);
    for (let d = new Date(start); d <= today; d = new Date(d.getTime() + 7 * 864e5)) {
      const date = ds(d); if (have.has(date)) continue;
      let i = real.findIndex((r) => t(r.date) > d.getTime()); if (i <= 0) continue; // only between two real entries
      const a = real[i - 1]; const b = real[i]; const k = (d.getTime() - t(a.date)) / (t(b.date) - t(a.date));
      const m = {}; ['chest', 'waist', 'hips', 'arms', 'thighs'].forEach((f) => { const v = lerp(a.measurements?.[f], b.measurements?.[f], k); if (v != null) m[f] = v; });
      const perf = (b.performance || []).filter((p) => (a.performance || []).some((q) => q.name === p.name)).map((p) => { const q = a.performance.find((x) => x.name === p.name); return { name: p.name, unit: p.unit, value: lerp(q.value, p.value, k) }; });
      progress.push({ user: uid, date, weight: lerp(a.weight, b.weight, k), bodyFat: lerp(a.bodyFat, b.bodyFat, k) || undefined, measurements: m, performance: perf, notes: '', seed: true });
    }
  }

  if (plan) {
    workouts.length = 0;
    const dow = today.getUTCDay(); const monday = new Date(today.getTime() - ((dow + 6) % 7) * 864e5);
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday.getTime() + i * 864e5); const tpl = SPLIT[d.getUTCDay()] || SUNDAY; const when = new Date(d.getTime() + 12 * 36e5); const done = d < today;
      const week = Math.max(0, Math.floor((monday - start) / (7 * 864e5)));
      workouts.push({
        user: uid, title: tpl[0], category: tpl[1], tags: tpl[2], notes: '', seed: true, dayOfWeek: DOW[d.getUTCDay()], completed: done, ...(done ? { completedAt: when } : {}), scheduledDate: when, createdAt: new Date(monday.getTime() + 9 * 36e5), updatedAt: when,
        exercises: tpl[4].map(([name, sets, reps, w0, inc, cap, note]) => ({ name, sets, reps, weight: w0 ? Math.round(Math.min(cap, w0 + inc * week) * 4) / 4 : 0, notes: note || '' })),
      });
    }
  }
  if (wonly) { meals.length = 0; progress.length = 0; }
  if (only) { meals.length = 0; if (!plan) workouts.length = 0; if (plan) progress.length = 0; }
  console.log(`${user.username}: ${meals.length} meals, ${workouts.length} workouts, ${progress.length} weekly progress entries (${ds(start)} to ${ds(today)}).`);
  if (flag('--dry')) { await mongoose.disconnect(); return; }

  if (meals.length) await Meal.collection.insertMany(meals);
  if (workouts.length) await Workout.collection.insertMany(workouts);
  if (progress.length) await Progress.collection.insertMany(progress);
  if (opt('--calories')) { await User.collection.updateOne({ _id: uid }, { $set: { 'goals.dailyCalories': kcalGoal } }); console.log(`Daily calorie goal set to ${kcalGoal}.`); }
  if (!plan && !flag('--keep-created') && user.createdAt > start) {
    await User.collection.updateOne({ _id: uid }, { $set: { createdAt: new Date(start.getTime() + 9 * 36e5) } });
    console.log(`Joined date moved from ${ds(user.createdAt)} to ${ds(start)} (so the Admin panel matches the history).`);
  }
  console.log('Done. Refresh the app (Ctrl+F5). To undo: node scripts/seedHistory.js ' + who + ' --clear');
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
