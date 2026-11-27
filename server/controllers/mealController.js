const Meal = require('../models/Meal');
const logger = require('../utils/logger');
const { isDate, todayUTC } = require('../utils/dates');

const num = (v) => (v === undefined || v === null || v === '' ? 0 : Number(v));

const clean = (b) => {
  const out = {};
  ['date', 'mealType', 'notes'].forEach((f) => { if (b[f] !== undefined) out[f] = b[f]; });
  if (b.items !== undefined) {
    out.items = (Array.isArray(b.items) ? b.items : []).map((i) => ({
      name: i.name, unit: i.unit || 'serving',
      quantity: i.quantity === '' || i.quantity === undefined ? 1 : Number(i.quantity),
      calories: num(i.calories), protein: num(i.protein), carbs: num(i.carbs), fat: num(i.fat),
    }));
  }
  return out;
};

const sum = (meals) => {
  const t = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  meals.forEach((m) => { Object.keys(t).forEach((k) => { t[k] += m.totals?.[k] || 0; }); });
  Object.keys(t).forEach((k) => { t[k] = Math.round(t[k] * 10) / 10; });
  return t;
};

// GET /api/meals/summary?date=YYYY-MM-DD  -> all meals of a day + totals + goal
exports.summary = async (req, res, next) => {
  try {
    const date = isDate(req.query.date) ? req.query.date : todayUTC();
    const meals = await Meal.find({ user: req.user._id, date }).sort({ createdAt: 1 });
    const byType = {};
    ['breakfast', 'lunch', 'dinner', 'snack'].forEach((t) => { byType[t] = sum(meals.filter((m) => m.mealType === t)); });
    res.json({ date, goal: req.user.goals?.dailyCalories ?? 2200, totals: sum(meals), byType, meals });
  } catch (err) { next(err); }
};

// GET /api/meals?search=&mealType=&from=&to=&page=&limit=   (history across all days)
exports.list = async (req, res, next) => {
  try {
    const { search, mealType, from, to } = req.query;
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);
    const q = { user: req.user._id };
    if (mealType) q.mealType = mealType;
    if (isDate(from) || isDate(to)) {
      q.date = {};
      if (isDate(from)) q.date.$gte = from;
      if (isDate(to)) q.date.$lte = to;
    }
    if (search) {
      const rx = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      q.$or = [{ 'items.name': rx }, { notes: rx }];
    }
    const [items, total] = await Promise.all([
      Meal.find(q).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Meal.countDocuments(q),
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) || 1 });
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const m = await Meal.findOne({ _id: req.params.id, user: req.user._id });
    if (!m) return res.status(404).json({ message: 'Meal not found' });
    res.json(m);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const m = await Meal.create({ ...clean(req.body), user: req.user._id });
    logger.activity(req.user._id, 'MEAL_CREATED', { id: m._id });
    res.status(201).json(m);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const m = await Meal.findOne({ _id: req.params.id, user: req.user._id });
    if (!m) return res.status(404).json({ message: 'Meal not found' });
    Object.assign(m, clean(req.body));
    await m.save();
    logger.activity(req.user._id, 'MEAL_UPDATED', { id: m._id });
    res.json(m);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const m = await Meal.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!m) return res.status(404).json({ message: 'Meal not found' });
    logger.activity(req.user._id, 'MEAL_DELETED', { id: m._id });
    res.json({ message: 'Meal deleted' });
  } catch (err) { next(err); }
};
