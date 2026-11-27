const Workout = require('../models/Workout');
const Meal = require('../models/Meal');
const Progress = require('../models/Progress');
const { addDays, localDay } = require('./dates');

const r1 = (n) => Math.round(n * 10) / 10;
const diffDays = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
const rangeDays = (from, to) => Array.from({ length: diffDays(from, to) + 1 }, (_, i) => addDays(from, i));
// local-day string -> UTC Date range (tz = Date.getTimezoneOffset() minutes)
const dayStart = (d, tz) => new Date(Date.parse(`${d}T00:00:00Z`) + tz * 60000);
const dayEnd = (d, tz) => new Date(Date.parse(`${addDays(d, 1)}T00:00:00Z`) + tz * 60000 - 1);

// Everything the Analytics page needs for [from, to] (inclusive, 'YYYY-MM-DD')
async function buildStats({ uid, from, to, goals, tz = 0, withDaily = true }) {
  const days = rangeDays(from, to);
  const [done, meals, weights] = await Promise.all([
    Workout.find({ user: uid, completed: true, completedAt: { $gte: dayStart(from, tz), $lte: dayEnd(to, tz) } }).select('completedAt category'),
    Meal.find({ user: uid, date: { $gte: from, $lte: to } }).select('date totals'),
    Progress.find({ user: uid, weight: { $gt: 0 }, date: { $gte: from, $lte: to } }).sort({ date: 1, createdAt: 1 }).select('date weight'),
  ]);

  const map = {};
  days.forEach((d) => { map[d] = { date: d, calories: 0, protein: 0, carbs: 0, fat: 0, workouts: 0, meals: 0 }; });
  meals.forEach((m) => {
    const x = map[m.date]; if (!x) return;
    x.calories += m.totals?.calories || 0; x.protein += m.totals?.protein || 0;
    x.carbs += m.totals?.carbs || 0; x.fat += m.totals?.fat || 0; x.meals += 1;
  });
  const categories = {};
  done.forEach((w) => {
    const x = map[localDay(w.completedAt, tz)]; if (!x) return;
    x.workouts += 1;
    categories[w.category || 'other'] = (categories[w.category || 'other'] || 0) + 1;
  });

  const goal = goals?.dailyCalories || 2200;
  const logged = days.filter((d) => map[d].meals > 0);
  const sum = (k) => logged.reduce((a, d) => a + map[d][k], 0);
  const onTarget = logged.filter((d) => Math.abs(map[d].calories - goal) <= goal * 0.1).length;
  const active = days.filter((d) => map[d].meals > 0 || map[d].workouts > 0);

  // longest run of consecutive active days
  let best = 0, run = 0;
  days.forEach((d) => { if (map[d].meals > 0 || map[d].workouts > 0) { run += 1; best = Math.max(best, run); } else run = 0; });

  const workoutsCompleted = done.length;
  const wStart = weights.length ? weights[0].weight : null;
  const wEnd = weights.length ? weights[weights.length - 1].weight : null;
  const stats = {
    days: days.length,
    workoutsCompleted,
    workoutsPerWeek: r1(workoutsCompleted / Math.max(days.length / 7, 1)),
    weeklyGoal: goals?.weeklyWorkouts ?? 3,
    activeDays: active.length,
    daysLogged: logged.length,
    mealsLogged: meals.length,
    avgCalories: logged.length ? Math.round(sum('calories') / logged.length) : 0,
    avgProtein: logged.length ? r1(sum('protein') / logged.length) : 0,
    avgCarbs: logged.length ? r1(sum('carbs') / logged.length) : 0,
    avgFat: logged.length ? r1(sum('fat') / logged.length) : 0,
    calorieGoal: goal,
    daysOnTarget: onTarget,
    adherence: logged.length ? Math.round((onTarget / logged.length) * 100) : 0,
    bestStreak: best,
    weightStart: wStart, weightEnd: wEnd,
    weightChange: weights.length >= 2 ? r1(wEnd - wStart) : null,
  };

  const out = { range: { from, to, days: days.length }, stats };
  if (withDaily) {
    const round = (o) => ({ ...o, calories: Math.round(o.calories), protein: r1(o.protein), carbs: r1(o.carbs), fat: r1(o.fat) });
    if (days.length <= 92) out.daily = days.map((d) => round(map[d]));
    else {
      // long ranges are grouped by week so charts stay readable
      out.daily = [];
      for (let i = 0; i < days.length; i += 7) {
        const chunk = days.slice(i, i + 7).map((d) => map[d]);
        const lg = chunk.filter((c) => c.meals > 0);
        const avg = (k) => (lg.length ? lg.reduce((a, c) => a + c[k], 0) / lg.length : 0);
        out.daily.push(round({ date: chunk[0].date, calories: avg('calories'), protein: avg('protein'), carbs: avg('carbs'), fat: avg('fat'), workouts: chunk.reduce((a, c) => a + c.workouts, 0), meals: lg.length }));
      }
      out.grouped = 'week';
    }
    out.categories = Object.entries(categories).map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
    out.weight = weights.map((w) => ({ date: w.date, weight: w.weight }));
  }
  return out;
}

// earliest day with any data (used for "All time")
async function firstDay(uid, tz, fallback) {
  const [m, p, w] = await Promise.all([
    Meal.findOne({ user: uid }).sort({ date: 1 }).select('date'),
    Progress.findOne({ user: uid }).sort({ date: 1 }).select('date'),
    Workout.findOne({ user: uid, completed: true }).sort({ completedAt: 1 }).select('completedAt'),
  ]);
  const c = [m?.date, p?.date, w?.completedAt && localDay(w.completedAt, tz)].filter(Boolean).sort();
  return c[0] || fallback;
}

const monthBounds = (month) => {
  const [y, m] = month.split('-').map(Number);
  const first = `${month}-01`;
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  return { first, last };
};

module.exports = { buildStats, firstDay, monthBounds, rangeDays, diffDays };
