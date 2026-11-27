// Creates in-app notifications. Reminders are generated "lazily": the app calls /api/notifications/sync
// (on load and every few minutes) and we create whatever is due. Each one has a dedupe key, so it is
// only ever created once per day/week even if sync runs many times.
const Notification = require('../models/Notification');
const Workout = require('../models/Workout');
const Meal = require('../models/Meal');
const Progress = require('../models/Progress');
const { addDays } = require('./dates');
const { buildStats } = require('./analytics');

// returns true when a new notification was created
async function notify(userId, { type, title, message = '', link = '', key }) {
  const r = await Notification.updateOne(
    { user: userId, key },
    { $setOnInsert: { user: userId, type, title, message, link, key, read: false } },
    { upsert: true }
  );
  return !!(r.upsertedCount || r.upsertedId);
}

const weekday = (day) => new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
const mondayOf = (day) => addDays(day, -((weekday(day) + 6) % 7));

/**
 * day  = the user's local date (YYYY-MM-DD)
 * time = the user's local time (HH:MM)
 * tz   = Date().getTimezoneOffset()
 */
async function syncForUser(user, { day, time, tz = 0 }) {
  const prefs = user.settings?.notifications || {};
  const goals = user.goals || {};
  const due = time >= (prefs.reminderTime || '18:00');
  const created = [];
  const add = async (n) => { if (await notify(user._id, n)) created.push(n.key); };

  const dayStart = new Date(Date.parse(`${day}T00:00:00Z`) + tz * 60000);
  const dayEnd = new Date(dayStart.getTime() + 864e5);

  // 1. workout reminder: something planned for today is still not done
  if (prefs.workoutReminder !== false && due) {
    const open = await Workout.find({ user: user._id, completed: false, scheduledDate: { $gte: dayStart, $lt: dayEnd } }).select('title').limit(5);
    if (open.length) {
      await add({
        type: 'workout_reminder', key: `wr:${day}`, link: '/workouts',
        title: open.length === 1 ? `Today's workout: ${open[0].title}` : `${open.length} workouts planned for today`,
        message: 'You have not completed it yet. Even a short session counts!',
      });
    }
  }

  // 2. meal reminder: nothing logged today
  if (prefs.mealReminder !== false && due) {
    const n = await Meal.countDocuments({ user: user._id, date: day });
    if (n === 0) await add({ type: 'meal_reminder', key: `mr:${day}`, link: '/nutrition', title: 'Log your meals', message: 'No meals logged yet today. Add them to keep your calories on track.' });
  }

  // 3. goal alerts
  if (prefs.goalAlerts !== false) {
    const weekStart = mondayOf(day);
    const goal = goals.dailyCalories || 2200;
    const weeklyGoal = goals.weeklyWorkouts ?? 3;

    if (weeklyGoal > 0) {
      const done = await Workout.countDocuments({ user: user._id, completed: true, completedAt: { $gte: new Date(Date.parse(`${weekStart}T00:00:00Z`) + tz * 60000), $lt: dayEnd } });
      if (done >= weeklyGoal) await add({ type: 'goal', key: `gw:${weekStart}`, link: '/analytics', title: 'Weekly workout goal reached! 🎉', message: `You completed ${done} workouts this week (goal ${weeklyGoal}).` });
    }

    const meals = await Meal.find({ user: user._id, date: day }).select('totals');
    const kcal = meals.reduce((a, m) => a + (m.totals?.calories || 0), 0);
    if (kcal > goal * 1.1) await add({ type: 'goal', key: `gc:${day}`, link: '/nutrition', title: 'Over your calorie goal today', message: `You have logged ${Math.round(kcal)} kcal. Your goal is ${goal} kcal.` });

    if (goals.targetWeight) {
      const latest = await Progress.findOne({ user: user._id, weight: { $gt: 0 } }).sort({ date: -1, createdAt: -1 }).select('weight');
      if (latest && Math.abs(latest.weight - goals.targetWeight) <= 0.5) {
        await add({ type: 'goal', key: `gt:${goals.targetWeight}`, link: '/progress', title: 'Target weight reached! 🏆', message: `You are at ${latest.weight} kg - your target was ${goals.targetWeight} kg.` });
      }
    }
  }

  // 4. weekly summary for the last finished week (Mon-Sun), only if there was activity
  if (prefs.weeklySummary !== false) {
    const thisMonday = mondayOf(day);
    const from = addDays(thisMonday, -7), to = addDays(thisMonday, -1);
    if (to >= (user.createdAt ? new Date(user.createdAt.getTime() - tz * 60000).toISOString().slice(0, 10) : '0000-00-00')) {  // account existed that week
      const { stats } = await buildStats({ uid: user._id, from, to, goals, tz, withDaily: false });
      if (stats.workoutsCompleted || stats.mealsLogged) {
        await add({
          type: 'weekly_summary', key: `ws:${from}`, link: '/analytics',
          title: 'Your weekly summary',
          message: `Last week: ${stats.workoutsCompleted} workout${stats.workoutsCompleted === 1 ? '' : 's'}, ${stats.activeDays} active days${stats.daysLogged ? `, avg ${stats.avgCalories} kcal/day` : ''}.`,
        });
      }
    }
  }
  return created;
}

module.exports = { notify, syncForUser, mondayOf };
