const mongoose = require('mongoose');
const User = require('../models/User');
const Workout = require('../models/Workout');
const Meal = require('../models/Meal');
const Progress = require('../models/Progress');
const Ticket = require('../models/Ticket');
const Announcement = require('../models/Announcement');
const Notification = require('../models/Notification');
const removeUser = require('../utils/removeUser');
const { notify } = require('../utils/notifier');
const { addDays, todayUTC } = require('../utils/dates');
const logger = require('../utils/logger');
const { PERMISSIONS, isMainAdmin } = require('../utils/permissions');

const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const paging = (q, def = 15) => ({ page: Math.max(parseInt(q.page) || 1, 1), limit: Math.min(Math.max(parseInt(q.limit) || def, 1), 50) });
const adminUser = (u) => ({ _id: u._id, name: u.name, username: u.username, email: u.email, role: u.role, delegatedAdmin: !!u.delegatedAdmin, isBlocked: u.isBlocked, isPublic: u.isPublic, profilePicture: u.profilePicture || '', createdAt: u.createdAt });

// ---------- dashboard ----------
// GET /api/admin/stats
exports.stats = async (req, res, next) => {
  try {
    const today = todayUTC(), weekAgo = addDays(today, -6);
    const since = new Date(Date.now() - 13 * 864e5);
    const [users, blocked, workouts, meals, progress, ticketRows, recentUsers, recentTickets, signups, mealUsers, workoutUsers] = await Promise.all([
      User.countDocuments({ role: 'user' }),
      User.countDocuments({ role: 'user', isBlocked: true }),
      Workout.countDocuments({ completed: true }), Meal.countDocuments(), Progress.countDocuments(),
      Ticket.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      User.find({ role: 'user' }).sort({ createdAt: -1 }).limit(5),
      Ticket.find().sort({ createdAt: -1 }).limit(5).populate('user', 'name username'),
      User.find({ role: 'user', createdAt: { $gte: since } }).select('createdAt'),
      Meal.distinct('user', { date: { $gte: weekAgo } }),
      Workout.distinct('user', { completed: true, completedAt: { $gte: new Date(Date.now() - 7 * 864e5) } }),
    ]);
    const tickets = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
    ticketRows.forEach((r) => { tickets[r._id] = r.n; });
    const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
    const byDay = Object.fromEntries(days.map((d) => [d, 0]));
    signups.forEach((u) => { const d = u.createdAt.toISOString().slice(0, 10); if (d in byDay) byDay[d] += 1; });
    const active = new Set([...mealUsers, ...workoutUsers].map(String)).size;
    res.json({
      users, blocked, active7: active, newThisWeek: signups.filter((u) => u.createdAt.toISOString().slice(0, 10) >= weekAgo).length,
      totals: { workouts, meals, progress }, tickets,
      signups: days.map((d) => ({ date: d, count: byDay[d] })),
      recentUsers: recentUsers.map(adminUser),
      recentTickets: recentTickets.map((t) => ({ _id: t._id, subject: t.subject, status: t.status, category: t.category, createdAt: t.createdAt, user: t.user && { name: t.user.name, username: t.user.username } })),
    });
  } catch (err) { next(err); }
};

// ---------- users ----------
// GET /api/admin/users?q=&status=active|blocked&role=user|admin&page=
exports.users = async (req, res, next) => {
  try {
    const { page, limit } = paging(req.query);
    const f = {};
    const q = String(req.query.q || '').trim().slice(0, 50);
    if (q) { const re = new RegExp(escapeRe(q), 'i'); f.$or = [{ name: re }, { username: re }, { email: re }]; }
    if (req.query.status === 'blocked') f.isBlocked = true;
    if (req.query.status === 'active') f.isBlocked = { $ne: true };
    if (['user', 'admin'].includes(req.query.role)) f.role = req.query.role;
    const [items, total] = await Promise.all([
      User.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      User.countDocuments(f),
    ]);
    // small activity summary per listed user
    const ids = items.map((u) => u._id);
    const agg = (M, extra = {}) => M.aggregate([{ $match: { user: { $in: ids }, ...extra } }, { $group: { _id: '$user', n: { $sum: 1 } } }]);
    const [w, m] = await Promise.all([agg(Workout, { completed: true }), agg(Meal)]);
    const wm = Object.fromEntries(w.map((r) => [String(r._id), r.n])), mm = Object.fromEntries(m.map((r) => [String(r._id), r.n]));
    res.json({ items: items.map((u) => ({ ...adminUser(u), workouts: wm[String(u._id)] || 0, meals: mm[String(u._id)] || 0 })), total, page, pages: Math.max(Math.ceil(total / limit), 1) });
  } catch (err) { next(err); }
};

const target = async (req, res) => {
  if (!validId(req.params.id)) { res.status(404).json({ message: 'User not found' }); return null; }
  const u = await User.findById(req.params.id);
  if (!u) { res.status(404).json({ message: 'User not found' }); return null; }
  return u;
};

// PATCH /api/admin/users/:id  { isBlocked?, role? }
exports.updateUser = async (req, res, next) => {
  try {
    const u = await target(req, res); if (!u) return;
    if (String(u._id) === String(req.user._id)) return res.status(400).json({ message: 'You cannot change your own account here' });
    const { isBlocked, role } = req.body || {};
    if (role !== undefined && !isMainAdmin(req.user)) return res.status(403).json({ message: 'Only the Main Admin can change admin access' });
    if (u.role === 'admin' && !isMainAdmin(req.user)) return res.status(403).json({ message: 'Only the Main Admin can change an admin account' });
    if (isBlocked !== undefined) {
      if (typeof isBlocked !== 'boolean') return res.status(400).json({ message: 'isBlocked must be true or false' });
      if (isBlocked && u.role === 'admin') return res.status(400).json({ message: 'Make this admin a normal user before blocking' });
      u.isBlocked = isBlocked;
    }
    if (role !== undefined) {
      if (!['user', 'admin'].includes(role)) return res.status(400).json({ message: 'Role must be user or admin' });
      if (role === 'admin' && u.isBlocked) return res.status(400).json({ message: 'Unblock this user first' });
      u.role = role;
      // promoted directly = delegated admin with every section; demoted = all admin data cleared
      u.delegatedAdmin = role === 'admin';
      u.adminPermissions = role === 'admin' ? [...PERMISSIONS] : [];
    }
    await u.save();
    logger.activity(req.user._id, `ADMIN_UPDATE_USER ${u.username}`);
    res.json(adminUser(u));
  } catch (err) { next(err); }
};

// DELETE /api/admin/users/:id
exports.deleteUser = async (req, res, next) => {
  try {
    const u = await target(req, res); if (!u) return;
    if (String(u._id) === String(req.user._id)) return res.status(400).json({ message: 'You cannot delete your own account here' });
    if (u.role === 'admin') return res.status(400).json({ message: 'Make this admin a normal user before deleting' });
    await removeUser(u);
    logger.activity(req.user._id, `ADMIN_DELETE_USER ${u.username}`);
    res.json({ message: 'User and all their data deleted' });
  } catch (err) { next(err); }
};

// ---------- tickets ----------
// GET /api/admin/tickets?status=&category=&q=&page=
exports.tickets = async (req, res, next) => {
  try {
    const { page, limit } = paging(req.query);
    const f = {};
    if (['open', 'in_progress', 'resolved', 'closed'].includes(req.query.status)) f.status = req.query.status;
    if (['bug', 'question', 'account', 'feedback', 'other'].includes(req.query.category)) f.category = req.query.category;
    const q = String(req.query.q || '').trim().slice(0, 50);
    if (q) f.subject = new RegExp(escapeRe(q), 'i');
    const [items, total] = await Promise.all([
      Ticket.find(f).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).populate('user', 'name username'),
      Ticket.countDocuments(f),
    ]);
    res.json({
      items: items.map((t) => ({ _id: t._id, subject: t.subject, category: t.category, status: t.status, rating: t.rating, replies: t.replies.length, createdAt: t.createdAt, updatedAt: t.updatedAt, user: t.user && { name: t.user.name, username: t.user.username } })),
      total, page, pages: Math.max(Math.ceil(total / limit), 1),
    });
  } catch (err) { next(err); }
};

const getTicket = async (req, res) => {
  if (!validId(req.params.id)) { res.status(404).json({ message: 'Ticket not found' }); return null; }
  const t = await Ticket.findById(req.params.id).populate('user', 'name username email').populate('replies.author', 'name');
  if (!t) { res.status(404).json({ message: 'Ticket not found' }); return null; }
  return t;
};

// GET /api/admin/tickets/:id
exports.ticket = async (req, res, next) => { try { const t = await getTicket(req, res); if (t) res.json(t); } catch (err) { next(err); } };

// POST /api/admin/tickets/:id/reply  { message }
exports.replyTicket = async (req, res, next) => {
  try {
    const t = await getTicket(req, res); if (!t) return;
    const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';
    if (message.length < 1 || message.length > 2000) return res.status(400).json({ message: 'Reply must be 1-2000 characters' });
    if (t.status === 'closed') return res.status(400).json({ message: 'This ticket is closed' });
    t.replies.push({ author: req.user._id, role: 'admin', message });
    if (t.status === 'open') t.status = 'in_progress';
    await t.save();
    await notify(t.user._id, { type: 'system', key: `t:${t._id}:${Date.now()}`, link: '/support', title: 'Support replied to your ticket', message: t.subject });
    logger.activity(req.user._id, 'ADMIN_TICKET_REPLY');
    res.json(await getTicket(req, res));
  } catch (err) { next(err); }
};

// PATCH /api/admin/tickets/:id  { status }
exports.setTicketStatus = async (req, res, next) => {
  try {
    const t = await getTicket(req, res); if (!t) return;
    const { status } = req.body || {};
    if (!['open', 'in_progress', 'resolved', 'closed'].includes(status)) return res.status(400).json({ message: 'Invalid status' });
    if (t.status !== status) {
      t.status = status; await t.save();
      if (status === 'resolved' || status === 'closed') {
        await notify(t.user._id, { type: 'system', key: `ts:${t._id}:${Date.now()}`, link: '/support', title: `Your ticket was marked ${status}`, message: t.subject });
      }
    }
    res.json(t);
  } catch (err) { next(err); }
};

// ---------- announcements ----------
const annInput = (b, partial) => {
  const out = {};
  const s = (v) => (typeof v === 'string' ? v.trim() : '');
  if (!partial || b.title !== undefined) { out.title = s(b.title); if (out.title.length < 3 || out.title.length > 100) return { error: 'Title must be 3-100 characters' }; }
  if (!partial || b.message !== undefined) { out.message = s(b.message); if (out.message.length < 3 || out.message.length > 500) return { error: 'Message must be 3-500 characters' }; }
  if (b.type !== undefined) { if (!['info', 'success', 'warning'].includes(b.type)) return { error: 'Invalid type' }; out.type = b.type; }
  if (b.active !== undefined) { if (typeof b.active !== 'boolean') return { error: 'active must be true or false' }; out.active = b.active; }
  if (b.expiresAt !== undefined) {
    if (b.expiresAt === null || b.expiresAt === '') out.expiresAt = null;
    else { const d = new Date(b.expiresAt); if (Number.isNaN(d.getTime())) return { error: 'Invalid expiry date' }; out.expiresAt = d; }
  }
  return { data: out };
};

// GET /api/admin/announcements
exports.announcements = async (req, res, next) => {
  try { res.json({ items: await Announcement.find().sort({ createdAt: -1 }).limit(100) }); } catch (err) { next(err); }
};

// POST /api/admin/announcements  -> also drops a notification into every member's bell
exports.createAnnouncement = async (req, res, next) => {
  try {
    const { data, error } = annInput(req.body || {}, false);
    if (error) return res.status(400).json({ message: error });
    const a = await Announcement.create({ ...data, createdBy: req.user._id });
    let sent = 0;
    if (a.active) {
      const users = await User.find({ isBlocked: { $ne: true } }).select('_id');
      const docs = users.map((u) => ({ user: u._id, type: 'system', title: a.title, message: a.message, link: '/dashboard', key: `a:${a._id}` }));
      if (docs.length) { await Notification.insertMany(docs); sent = docs.length; }
    }
    logger.activity(req.user._id, 'ADMIN_ANNOUNCEMENT');
    res.status(201).json({ announcement: a, notified: sent });
  } catch (err) { next(err); }
};

// PATCH /api/admin/announcements/:id
exports.updateAnnouncement = async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ message: 'Announcement not found' });
    const { data, error } = annInput(req.body || {}, true);
    if (error) return res.status(400).json({ message: error });
    const a = await Announcement.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
    if (!a) return res.status(404).json({ message: 'Announcement not found' });
    res.json(a);
  } catch (err) { next(err); }
};

// DELETE /api/admin/announcements/:id
exports.deleteAnnouncement = async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ message: 'Announcement not found' });
    const a = await Announcement.findByIdAndDelete(req.params.id);
    if (!a) return res.status(404).json({ message: 'Announcement not found' });
    await Notification.deleteMany({ key: `a:${a._id}` });
    res.json({ message: 'Announcement deleted' });
  } catch (err) { next(err); }
};

// GET /api/announcements/active  (any logged-in user) - banner on the dashboard
exports.activeAnnouncements = async (req, res, next) => {
  try {
    const items = await Announcement.find({ active: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }).sort({ createdAt: -1 }).limit(3).select('title message type createdAt');
    res.json({ items });
  } catch (err) { next(err); }
};
