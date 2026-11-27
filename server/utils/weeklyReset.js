// Weekly reset: a workout plan is reused every week. On Monday (the user's local time) every workout that was
// completed in an EARLIER week is un-ticked, and a read-only copy of that completion is kept (archived: true),
// so Analytics, streaks and exports still see the history. Archived copies are hidden from the Workouts list.
const Workout = require('../models/Workout');
const { addDays, localDay } = require('./dates');

const weekStartOf = (tz = 0, now = new Date()) => {
  const today = localDay(now, tz);
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  const monday = addDays(today, -((dow + 6) % 7));
  return new Date(Date.parse(`${monday}T00:00:00Z`) + tz * 60000);
};

async function weeklyReset(uid, tz = 0) {
  const weekStart = weekStartOf(tz);
  const filter = { user: uid, completed: true, archived: { $ne: true }, completedAt: { $lt: weekStart } };
  const old = await Workout.find(filter).select('_id').lean();
  let n = 0;
  for (const { _id } of old) {
    // atomic: only one request can "win" a workout, so concurrent calls never create duplicate copies
    const before = await Workout.findOneAndUpdate({ _id, ...filter }, { $set: { completed: false }, $unset: { completedAt: 1 } }, { new: false }).lean();
    if (!before) continue;
    const { _id: _drop, __v, ...copy } = before;
    await Workout.collection.insertOne({ ...copy, archived: true });
    n += 1;
  }
  return n;
}

module.exports = { weeklyReset, weekStartOf };
