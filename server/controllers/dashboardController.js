const Workout = require('../models/Workout');
const { weeklyReset } = require('../utils/weeklyReset');
const Meal = require('../models/Meal');
const Progress = require('../models/Progress');
const { isDate, addDays, lastNDays, localDay, todayUTC } = require('../utils/dates');

// GET /api/dashboard?date=YYYY-MM-DD&tz=<Date().getTimezoneOffset()>
exports.get = async (req, res, next) => {
  try {
    const today = isDate(req.query.date) ? req.query.date : todayUTC();
    const tz = parseInt(req.query.tz) || 0;
    const uid = req.user._id;
    await weeklyReset(uid, tz);
    const days7 = lastNDays(today, 7);
    const start60 = addDays(today, -60);

    const [total, completed, recent, doneDocs, meals, weights, completedAll] = await Promise.all([
      Workout.countDocuments({ user: uid, archived: { $ne: true } }),
      Workout.countDocuments({ user: uid, completed: true, archived: { $ne: true } }),
      Workout.find({ user: uid, archived: { $ne: true } }).sort({ createdAt: -1 }).limit(5),
      Workout.find({ user: uid, completed: true, completedAt: { $gte: new Date(Date.now() - 70 * 864e5) } }).select('completedAt'),
      Meal.find({ user: uid, date: { $gte: start60, $lte: today } }).select('date totals'),
      Progress.find({ user: uid, weight: { $gt: 0 } }).sort({ date: 1, createdAt: 1 }).select('date weight'),
      Workout.countDocuments({ user: uid, completed: true }), // lifetime: this week's ticks + archived history
    ]);

    const wMap = {}; doneDocs.forEach((w) => { const d = localDay(w.completedAt, tz); wMap[d] = (wMap[d] || 0) + 1; });
    const cMap = {}, todayTotals = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    meals.forEach((m) => {
      cMap[m.date] = (cMap[m.date] || 0) + (m.totals?.calories || 0);
      if (m.date === today) Object.keys(todayTotals).forEach((k) => { todayTotals[k] += m.totals?.[k] || 0; });
    });
    Object.keys(todayTotals).forEach((k) => { todayTotals[k] = Math.round(todayTotals[k] * 10) / 10; });

    const weekly = days7.map((d) => ({ date: d, workouts: wMap[d] || 0, calories: Math.round(cMap[d] || 0) }));

    // streak = consecutive days (ending today, or yesterday if today is empty) with any activity
    const active = new Set([...Object.keys(wMap), ...Object.keys(cMap)]);
    let streak = 0, cursor = active.has(today) ? today : addDays(today, -1);
    while (active.has(cursor)) { streak += 1; cursor = addDays(cursor, -1); }

    const goals = req.user.goals || {};
    res.json({
      today,
      workouts: {
        total, completed, completedAll, pending: Math.max(total - completed, 0),
        last7: weekly.reduce((a, d) => a + d.workouts, 0),
        weeklyGoal: goals.weeklyWorkouts ?? 3,
        recent,
      },
      nutrition: { today: todayTotals, goal: goals.dailyCalories ?? 2200 },
      progress: {
        latestWeight: weights.length ? weights[weights.length - 1].weight : null,
        firstWeight: weights.length ? weights[0].weight : null,
        targetWeight: goals.targetWeight ?? null,
        series: weights.slice(-12).map((w) => ({ date: w.date, weight: w.weight })),
      },
      weekly,
      streak,
    });
  } catch (err) { next(err); }
};
