const { isDate, addDays, todayUTC } = require('../utils/dates');
const { buildStats, firstDay, monthBounds, diffDays } = require('../utils/analytics');

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// GET /api/analytics?range=7|30|90|all&date=YYYY-MM-DD&tz=<offset minutes>
exports.range = async (req, res, next) => {
  try {
    const range = String(req.query.range || '30');
    if (!['7', '30', '90', 'all'].includes(range)) return res.status(400).json({ message: 'range must be 7, 30, 90 or all' });
    const today = isDate(req.query.date) ? req.query.date : todayUTC();
    const tz = parseInt(req.query.tz) || 0;
    const uid = req.user._id;

    let from;
    if (range === 'all') {
      from = await firstDay(uid, tz, today);
      if (diffDays(from, today) > 729) from = addDays(today, -729); // cap at ~2 years
    } else from = addDays(today, -(Number(range) - 1));

    const current = await buildStats({ uid, from, to: today, goals: req.user.goals, tz });
    let previous = null;
    if (range !== 'all') {
      const len = Number(range);
      previous = (await buildStats({ uid, from: addDays(from, -len), to: addDays(from, -1), goals: req.user.goals, tz, withDaily: false })).stats;
    }
    res.json({ ...current, previous, range: { ...current.range, key: range } });
  } catch (err) { next(err); }
};

// GET /api/analytics/monthly?month=YYYY-MM&date=YYYY-MM-DD&tz=
exports.monthly = async (req, res, next) => {
  try {
    const today = isDate(req.query.date) ? req.query.date : todayUTC();
    const tz = parseInt(req.query.tz) || 0;
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.month || '') ? req.query.month : today.slice(0, 7);
    if (month > today.slice(0, 7)) return res.status(400).json({ message: 'Month is in the future' });
    const uid = req.user._id;

    const { first, last } = monthBounds(month);
    const to = last > today ? today : last;
    const current = await buildStats({ uid, from: first, to, goals: req.user.goals, tz });

    // previous calendar month for comparison
    const prevLast = addDays(first, -1);
    const prev = await buildStats({ uid, from: `${prevLast.slice(0, 7)}-01`, to: prevLast, goals: req.user.goals, tz, withDaily: false });

    // week-by-week breakdown (days 1-7, 8-14, ...)
    const weeks = [];
    for (let s = first; s <= to; s = addDays(s, 7)) {
      const e = addDays(s, 6) > to ? to : addDays(s, 6);
      const w = (await buildStats({ uid, from: s, to: e, goals: req.user.goals, tz, withDaily: false })).stats;
      weeks.push({ from: s, to: e, workouts: w.workoutsCompleted, avgCalories: w.avgCalories, daysLogged: w.daysLogged, daysOnTarget: w.daysOnTarget, activeDays: w.activeDays });
    }

    const [y, m] = month.split('-').map(Number);
    res.json({ month, label: `${MONTHS[m - 1]} ${y}`, partial: last > today, ...current, previous: prev.stats, previousLabel: MONTHS[(m + 10) % 12], weeks });
  } catch (err) { next(err); }
};

// GET /api/analytics/exercises            -> list of exercises the user has logged (completed workouts only)
// GET /api/analytics/exercises?name=Squat -> per-day best weight + volume for that exercise
exports.exercises = async (req, res, next) => {
  try {
    const { localDay } = require('../utils/dates');
    const Workout = require('../models/Workout');
    const tz = parseInt(req.query.tz) || 0;
    const workouts = await Workout.find({ user: req.user._id, completed: true }).select('exercises completedAt createdAt');
    const key = (n) => String(n).trim().toLowerCase();

    if (!req.query.name) {
      const map = {};
      workouts.forEach((w) => w.exercises.forEach((e) => {
        const k = key(e.name);
        const m = map[k] || (map[k] = { name: e.name, sessions: 0, best: 0 });
        m.sessions += 1; m.best = Math.max(m.best, e.weight || 0);
      }));
      return res.json({ exercises: Object.values(map).sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name)) });
    }

    const k = key(req.query.name);
    // one point per completed workout (so two sessions on the same day still count as two)
    const sorted = workouts.slice().sort((x, y) => new Date(x.completedAt || x.createdAt) - new Date(y.completedAt || y.createdAt));
    const series = [];
    sorted.forEach((w) => {
      const sets = w.exercises.filter((e) => key(e.name) === k);
      if (!sets.length) return;
      series.push({
        date: localDay(w.completedAt || w.createdAt, tz),
        weight: Math.max(...sets.map((e) => e.weight || 0)),
        volume: sets.reduce((t, e) => t + (e.sets || 0) * (e.reps || 0) * (e.weight || 0), 0),
      });
    });
    const ws = series.map((s) => s.weight);
    res.json({
      name: req.query.name, series,
      summary: {
        sessions: series.length,
        best: ws.length ? Math.max(...ws) : 0,
        first: ws[0] || 0,
        last: ws[ws.length - 1] || 0,
        change: ws.length > 1 ? +(ws[ws.length - 1] - ws[0]).toFixed(2) : 0,
      },
    });
  } catch (err) { next(err); }
};
