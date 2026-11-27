const User = require('../models/User');
const Follow = require('../models/Follow');
const Workout = require('../models/Workout');
const logger = require('../utils/logger');
const { notify } = require('../utils/notifier');
const { buildStats } = require('../utils/analytics');
const { isDate, addDays, todayUTC } = require('../utils/dates');

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// only these fields are ever shown about other members - never email, weight, meals or measurements
const card = (u, followingSet) => ({
  id: u._id, name: u.name, username: u.username, profilePicture: u.profilePicture || '', bio: u.bio || '',
  isFollowing: followingSet ? followingSet.has(String(u._id)) : false,
});
// a member other people may see: exists, is public, not blocked, not an admin
const visible = { isPublic: true, isBlocked: { $ne: true }, role: 'user' };

const followingSetFor = async (me, ids) => {
  const rows = await Follow.find({ follower: me, following: { $in: ids } }).select('following');
  return new Set(rows.map((r) => String(r.following)));
};

// GET /api/people?q=&page=&limit=   find members (public profiles only)
exports.search = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 50);
    const q = String(req.query.q || '').trim().slice(0, 40);
    const filter = { ...visible, _id: { $ne: req.user._id } };
    if (q) { const re = new RegExp(escapeRe(q), 'i'); filter.$or = [{ name: re }, { username: re }]; }
    const [users, total] = await Promise.all([
      User.find(filter).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).select('name username profilePicture bio'),
      User.countDocuments(filter),
    ]);
    const set = await followingSetFor(req.user._id, users.map((u) => u._id));
    res.json({ items: users.map((u) => card(u, set)), total, page, pages: Math.max(Math.ceil(total / limit), 1) });
  } catch (err) { next(err); }
};

// GET /api/people/me/following | /me/followers
const connections = (dir) => async (req, res, next) => {
  try {
    const mine = dir === 'following' ? { follower: req.user._id } : { following: req.user._id };
    const other = dir === 'following' ? 'following' : 'follower';
    const rows = await Follow.find(mine).sort({ createdAt: -1 }).limit(200);
    const ids = rows.map((r) => r[other]);
    const users = await User.find({ _id: { $in: ids }, ...visible }).select('name username profilePicture bio');
    const set = await followingSetFor(req.user._id, ids);
    const byId = new Map(users.map((u) => [String(u._id), u]));
    res.json({ items: ids.map((id) => byId.get(String(id))).filter(Boolean).map((u) => card(u, set)) });
  } catch (err) { next(err); }
};
exports.following = connections('following');
exports.followers = connections('followers');

const findTarget = async (username) => User.findOne({ username: String(username || '').toLowerCase() });

// GET /api/people/:username?date=&tz=   public profile
exports.profile = async (req, res, next) => {
  try {
    const u = await findTarget(req.params.username);
    const self = u && String(u._id) === String(req.user._id);
    if (!u || u.isBlocked || u.role === 'admin') return res.status(404).json({ message: 'Member not found' });
    if (!u.isPublic && !self) return res.status(403).json({ message: 'This profile is private' });

    const today = isDate(req.query.date) ? req.query.date : todayUTC();
    const tz = parseInt(req.query.tz) || 0;
    const [followers, following, isF, s] = await Promise.all([
      Follow.countDocuments({ following: u._id }), Follow.countDocuments({ follower: u._id }),
      Follow.exists({ follower: req.user._id, following: u._id }),
      buildStats({ uid: u._id, from: addDays(today, -29), to: today, goals: u.goals, tz }),
    ]);
    const total = await Workout.countDocuments({ user: u._id, completed: true });
    res.json({
      ...card(u, new Set(isF ? [String(u._id)] : [])),
      isSelf: !!self, isPublic: u.isPublic, joined: u.createdAt, followers, following,
      activity: { workoutsTotal: total, workouts30: s.stats.workoutsCompleted, activeDays30: s.stats.activeDays, bestStreak30: s.stats.bestStreak, categories: s.categories || [] },
    });
  } catch (err) { next(err); }
};

// POST /api/people/:username/follow
exports.follow = async (req, res, next) => {
  try {
    const u = await findTarget(req.params.username);
    if (!u || u.isBlocked || u.role === 'admin') return res.status(404).json({ message: 'Member not found' });
    if (String(u._id) === String(req.user._id)) return res.status(400).json({ message: 'You cannot follow yourself' });
    if (!u.isPublic) return res.status(403).json({ message: 'This profile is private' });
    const r = await Follow.updateOne({ follower: req.user._id, following: u._id }, { $setOnInsert: { follower: req.user._id, following: u._id } }, { upsert: true });
    if (r.upsertedCount || r.upsertedId) {
      await notify(u._id, { type: 'follow', key: `f:${req.user._id}`, link: `/people/${req.user.username}`, title: `${req.user.name} started following you`, message: `@${req.user.username}` });
      logger.activity(req.user._id, 'FOLLOW');
    }
    res.json({ isFollowing: true, followers: await Follow.countDocuments({ following: u._id }) });
  } catch (err) { next(err); }
};

// DELETE /api/people/:username/follow
exports.unfollow = async (req, res, next) => {
  try {
    const u = await findTarget(req.params.username);
    if (!u) return res.status(404).json({ message: 'Member not found' });
    await Follow.deleteOne({ follower: req.user._id, following: u._id });
    logger.activity(req.user._id, 'UNFOLLOW');
    res.json({ isFollowing: false, followers: await Follow.countDocuments({ following: u._id }) });
  } catch (err) { next(err); }
};
