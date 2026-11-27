const Progress = require('../models/Progress');
const logger = require('../utils/logger');
const { isDate } = require('../utils/dates');

const numOrUndef = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));

const clean = (b) => {
  const out = {};
  if (b.date !== undefined) out.date = b.date;
  if (b.notes !== undefined) out.notes = b.notes;
  out.weight = numOrUndef(b.weight);
  out.bodyFat = numOrUndef(b.bodyFat);
  const m = {};
  ['chest', 'waist', 'hips', 'arms', 'thighs'].forEach((k) => {
    const v = numOrUndef(b.measurements?.[k]);
    if (v !== undefined) m[k] = v;
  });
  out.measurements = m;
  out.performance = (Array.isArray(b.performance) ? b.performance : [])
    .filter((p) => p && String(p.name || '').trim() !== '')
    .map((p) => ({ name: p.name, value: numOrUndef(p.value), unit: p.unit || '' }));
  return out;
};

const hasData = (o) =>
  o.weight !== undefined || o.bodyFat !== undefined || Object.keys(o.measurements).length > 0 || o.performance.length > 0;

// GET /api/progress?from=&to=&page=&limit=
exports.list = async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);
    const q = { user: req.user._id };
    if (isDate(from) || isDate(to)) {
      q.date = {};
      if (isDate(from)) q.date.$gte = from;
      if (isDate(to)) q.date.$lte = to;
    }
    const [items, total] = await Promise.all([
      Progress.find(q).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Progress.countDocuments(q),
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  } catch (err) { next(err); }
};

// GET /api/progress/series  -> all entries oldest -> newest (for charts)
exports.series = async (req, res, next) => {
  try {
    const items = await Progress.find({ user: req.user._id }).sort({ date: 1, createdAt: 1 }).limit(365);
    res.json(items);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const p = await Progress.findOne({ _id: req.params.id, user: req.user._id });
    if (!p) return res.status(404).json({ message: 'Entry not found' });
    res.json(p);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const data = clean(req.body);
    if (!hasData(data)) return res.status(400).json({ message: 'Enter at least one value (weight, measurement or performance)' });
    const p = await Progress.create({ ...data, user: req.user._id });
    logger.activity(req.user._id, 'PROGRESS_CREATED', { id: p._id });
    res.status(201).json(p);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const p = await Progress.findOne({ _id: req.params.id, user: req.user._id });
    if (!p) return res.status(404).json({ message: 'Entry not found' });
    const data = clean(req.body);
    if (!hasData(data)) return res.status(400).json({ message: 'Enter at least one value (weight, measurement or performance)' });
    p.date = data.date ?? p.date;
    if (data.notes !== undefined) p.notes = data.notes;
    p.weight = data.weight;
    p.bodyFat = data.bodyFat;
    p.measurements = data.measurements;
    p.performance = data.performance;
    await p.save();
    logger.activity(req.user._id, 'PROGRESS_UPDATED', { id: p._id });
    res.json(p);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const p = await Progress.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!p) return res.status(404).json({ message: 'Entry not found' });
    logger.activity(req.user._id, 'PROGRESS_DELETED', { id: p._id });
    res.json({ message: 'Entry deleted' });
  } catch (err) { next(err); }
};
