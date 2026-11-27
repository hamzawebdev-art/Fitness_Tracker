const Workout = require('../models/Workout');
const logger = require('../utils/logger');
const { computePlan, validatePlanInput } = require('../utils/planner');
const { publicUser } = require('./authController');

const savedInputs = (u) => {
  const p = u.toObject().plan;
  return p && p.weight ? p : null;
};

// GET /api/plan  -> saved inputs + calculated plan (or nulls)
exports.get = (req, res) => {
  const inputs = savedInputs(req.user);
  if (!inputs) return res.json({ inputs: null, result: null });
  const { _id, ...clean } = inputs;
  res.json({ inputs: clean, result: computePlan(clean) });
};

// PUT /api/plan  -> validate, save inputs, return the plan
exports.save = async (req, res, next) => {
  try {
    const { value, error } = validatePlanInput(req.body);
    if (error) return res.status(400).json({ message: error });
    req.user.plan = value;
    await req.user.save();
    logger.activity(req.user._id, 'PLAN_SAVED');
    res.json({ inputs: value, result: computePlan(value) });
  } catch (err) { next(err); }
};

// POST /api/plan/apply-goals -> copy calories / target weight / workouts per week into the user's goals
exports.applyGoals = async (req, res, next) => {
  try {
    const inputs = savedInputs(req.user);
    if (!inputs) return res.status(400).json({ message: 'Create your plan first' });
    const { _id, ...clean } = inputs;
    const plan = computePlan(clean);
    req.user.goals.dailyCalories = Math.min(10000, Math.max(800, plan.intake));
    req.user.goals.targetWeight = plan.targetWeight;
    req.user.goals.weeklyWorkouts = Math.min(14, Math.max(1, plan.burn.sessions));
    await req.user.save();
    logger.activity(req.user._id, 'PLAN_GOALS_APPLIED');
    res.json({ user: publicUser(req.user) });
  } catch (err) { next(err); }
};

// POST /api/plan/create-workouts -> turn the weekly schedule into real workouts (replaces old unfinished plan workouts)
exports.createWorkouts = async (req, res, next) => {
  try {
    const inputs = savedInputs(req.user);
    if (!inputs) return res.status(400).json({ message: 'Create your plan first' });
    const { _id, ...clean } = inputs;
    const plan = computePlan(clean);
    await Workout.deleteMany({ user: req.user._id, notes: 'Smart Plan', completed: false });
    const docs = plan.schedule.filter((d) => d.type !== 'rest');
    for (const d of docs) {
      await Workout.create({
        user: req.user._id, title: d.title, category: d.category, dayOfWeek: d.day,
        tags: ['plan', plan.goal], notes: 'Smart Plan', exercises: d.exercises,
      });
    }
    logger.activity(req.user._id, 'PLAN_WORKOUTS_CREATED', { count: docs.length });
    res.status(201).json({ created: docs.length });
  } catch (err) { next(err); }
};
