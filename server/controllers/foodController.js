const mongoose = require('mongoose');
const Food = require('../models/Food');
const AppFlag = require('../models/AppFlag');
const logger = require('../utils/logger');
const defaults = require('../data/foods.json');

const shape = (f) => ({ _id: f._id, name: f.name, cat: f.category, quantity: f.quantity, unit: f.unit, calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat, alias: f.aliases || [] });

// First use: fill the library with the built-in foods once. If an admin later deletes foods, they stay deleted.
let seeding;
const ensureSeeded = () => {
  if (!seeding) seeding = (async () => {
    if (await AppFlag.findOne({ key: 'foods_seeded' })) return;
    if ((await Food.countDocuments()) === 0) await Food.insertMany(defaults.map((d) => ({ ...d, nameKey: d.name.toLowerCase() })), { ordered: false }).catch(() => {});
    await AppFlag.updateOne({ key: 'foods_seeded' }, { $set: { value: '1' } }, { upsert: true });
  })().finally(() => { seeding = null; });
  return seeding;
};

// GET /api/foods  (members) and GET /api/admin/foods
exports.list = async (req, res, next) => {
  try {
    await ensureSeeded();
    const items = await Food.find().sort({ name: 1 });
    res.json({ items: items.map(shape), total: items.length });
  } catch (err) { next(err); }
};

const clean = (b = {}) => ({
  name: String(b.name ?? '').trim(), category: b.category, quantity: b.quantity === undefined || b.quantity === null || b.quantity === '' ? undefined : Number(b.quantity),
  unit: String(b.unit ?? '').trim(),
  calories: Number(b.calories) || 0, protein: Number(b.protein) || 0, carbs: Number(b.carbs) || 0, fat: Number(b.fat) || 0,
  aliases: Array.isArray(b.alias) ? b.alias.map(String).filter(Boolean).slice(0, 10) : String(b.alias || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 10),
});
const fail = (err, res, next) => {
  if (err.code === 11000) return res.status(409).json({ message: 'A food with this name already exists' });
  if (err.name === 'ValidationError') return res.status(400).json({ message: Object.values(err.errors)[0].message });
  return next(err);
};

// POST /api/admin/foods
exports.create = async (req, res, next) => {
  try {
    await ensureSeeded();
    const f = await Food.create(clean(req.body));
    logger.activity(req.user._id, `FOOD_ADDED ${f.name}`);
    res.status(201).json(shape(f));
  } catch (err) { fail(err, res, next); }
};

// PATCH /api/admin/foods/:id
exports.update = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Food not found' });
    const f = await Food.findById(req.params.id);
    if (!f) return res.status(404).json({ message: 'Food not found' });
    f.set(clean({ ...f.toObject(), alias: f.aliases, ...req.body })); await f.save();
    logger.activity(req.user._id, `FOOD_EDITED ${f.name}`);
    res.json(shape(f));
  } catch (err) { fail(err, res, next); }
};

// DELETE /api/admin/foods/:id  (meals members already logged keep their own copy of the numbers)
exports.remove = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Food not found' });
    const f = await Food.findByIdAndDelete(req.params.id);
    if (!f) return res.status(404).json({ message: 'Food not found' });
    logger.activity(req.user._id, `FOOD_DELETED ${f.name}`);
    res.json({ message: 'Food deleted' });
  } catch (err) { next(err); }
};
