const Workout = require('../models/Workout');
const { weeklyReset } = require('../utils/weeklyReset');
const logger = require('../utils/logger');
const { notify } = require('../utils/notifier');

const clean = (b) => {
  const out = {};
  ['title', 'category', 'notes', 'dayOfWeek', 'scheduledDate'].forEach((f) => {
    if (b[f] !== undefined) out[f] = b[f];
  });
  if (b.tags !== undefined) {
    const arr = Array.isArray(b.tags) ? b.tags : String(b.tags).split(',');
    out.tags = [...new Set(arr.map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
  }
  if (b.exercises !== undefined) out.exercises = b.exercises;
  return out;
};

// GET /api/workouts?search=&category=&tag=&completed=&page=&limit=&sort=
exports.list = async (req, res, next) => {
  try {
    const { search, category, tag, completed, sort = '-createdAt' } = req.query;
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);

    await weeklyReset(req.user._id, parseInt(req.query.tz) || 0);
    const q = { user: req.user._id, archived: { $ne: true } };
    if (category) q.category = category;
    if (tag) q.tags = String(tag).toLowerCase();
    if (completed === 'true' || completed === 'false') q.completed = completed === 'true';
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      q.$or = [{ title: rx }, { 'exercises.name': rx }, { tags: rx }];
    }
    const sortMap = { '-createdAt': { createdAt: -1 }, createdAt: { createdAt: 1 }, title: { title: 1 }, '-title': { title: -1 } };

    const [items, total] = await Promise.all([
      Workout.find(q).sort(sortMap[sort] || sortMap['-createdAt']).skip((page - 1) * limit).limit(limit),
      Workout.countDocuments(q),
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const w = await Workout.findOne({ _id: req.params.id, user: req.user._id });
    if (!w) return res.status(404).json({ message: 'Workout not found' });
    res.json(w);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const w = await Workout.create({ ...clean(req.body), user: req.user._id });
    logger.activity(req.user._id, 'WORKOUT_CREATED', { id: w._id });
    res.status(201).json(w);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const w = await Workout.findOne({ _id: req.params.id, user: req.user._id });
    if (!w) return res.status(404).json({ message: 'Workout not found' });
    Object.assign(w, clean(req.body));
    await w.save();
    logger.activity(req.user._id, 'WORKOUT_UPDATED', { id: w._id });
    res.json(w);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const w = await Workout.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!w) return res.status(404).json({ message: 'Workout not found' });
    logger.activity(req.user._id, 'WORKOUT_DELETED', { id: w._id });
    res.json({ message: 'Workout deleted' });
  } catch (err) { next(err); }
};

// PATCH /api/workouts/:id/complete  (toggle)
exports.toggleComplete = async (req, res, next) => {
  try {
    const w = await Workout.findOne({ _id: req.params.id, user: req.user._id });
    if (!w) return res.status(404).json({ message: 'Workout not found' });
    w.completed = !w.completed;
    w.completedAt = w.completed ? new Date() : undefined;
    await w.save();
    logger.activity(req.user._id, w.completed ? 'WORKOUT_COMPLETED' : 'WORKOUT_UNCOMPLETED', { id: w._id });
    if (w.completed && req.user.settings?.notifications?.goalAlerts !== false) {
      await notify(req.user._id, {
        type: 'goal', key: `wc:${w._id}:${w.completedAt.getTime()}`, link: '/workouts',
        title: 'Workout completed 💪', message: `Great job finishing "${w.title}"!`,
      }).catch(() => {});
    }
    res.json(w);
  } catch (err) { next(err); }
};
