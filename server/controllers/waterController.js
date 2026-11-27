const Water = require('../models/Water');
const { computePlan } = require('../utils/planner');
const { isDate, todayUTC, addDays } = require('../utils/dates');

const GLASS_ML = 250;

// Daily goal in litres: the Smart Plan's water target, else 3.5 ml per kg body weight (min 2 L), else 2.5 L.
function goalLitres(user) {
  const p = user.toObject().plan;
  if (p && p.weight) { try { return computePlan(p).water; } catch (e) { /* fall through */ } }
  if (user.weight > 0) return Math.round(Math.max(2, user.weight * 0.035) * 10) / 10;
  return 2.5;
}
const info = (user, date, glasses, week = []) => {
  const litres = goalLitres(user);
  return { date, glasses, glassMl: GLASS_ML, goalLitres: litres, goalGlasses: Math.ceil((litres * 1000) / GLASS_ML), drunkLitres: Math.round(glasses * GLASS_ML) / 1000, week };
};
const pickDate = (v) => (isDate(v) ? v : todayUTC());

// GET /api/water?date=YYYY-MM-DD  -> today's glasses, the goal and the last 7 days
exports.get = async (req, res, next) => {
  try {
    const date = pickDate(req.query.date);
    const docs = await Water.find({ user: req.user._id, date: { $gte: addDays(date, -6), $lte: date } });
    const map = Object.fromEntries(docs.map((d) => [d.date, d.glasses]));
    const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(date, i - 6); return { date: d, glasses: map[d] || 0 }; });
    res.json(info(req.user, date, map[date] || 0, week));
  } catch (err) { next(err); }
};

// PUT /api/water  { date, delta: +1|-1 }  or  { date, glasses: n }
exports.update = async (req, res, next) => {
  try {
    const date = pickDate(req.body.date);
    const { delta, glasses } = req.body;
    let doc = await Water.findOne({ user: req.user._id, date });
    const current = doc ? doc.glasses : 0;
    let next_;
    if (Number.isInteger(glasses)) next_ = glasses;
    else if (Number.isInteger(delta) && Math.abs(delta) <= 5) next_ = current + delta;
    else return res.status(400).json({ message: 'Send an integer "delta" or "glasses"' });
    next_ = Math.min(Math.max(next_, 0), 40);
    doc = await Water.findOneAndUpdate({ user: req.user._id, date }, { glasses: next_ }, { upsert: true, new: true, setDefaultsOnInsert: true });
    res.json(info(req.user, date, doc.glasses));
  } catch (err) { next(err); }
};
