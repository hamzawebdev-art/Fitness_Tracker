const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const { syncForUser } = require('../utils/notifier');
const { isDate, todayUTC } = require('../utils/dates');

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

// GET /api/notifications?limit=30&unread=true
exports.list = async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 30, 1), 100);
    const q = { user: req.user._id };
    if (req.query.unread === 'true') q.read = false;
    const [items, unread] = await Promise.all([
      Notification.find(q).sort({ createdAt: -1 }).limit(limit),
      Notification.countDocuments({ user: req.user._id, read: false }),
    ]);
    res.json({ items, unread });
  } catch (err) { next(err); }
};

// POST /api/notifications/sync  { date, time, tz }  -> creates whatever reminders are due now
exports.sync = async (req, res, next) => {
  try {
    const b = req.body || {};
    const day = isDate(b.date) ? b.date : todayUTC();
    const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time || '') ? b.time : new Date().toISOString().slice(11, 16);
    const tz = parseInt(b.tz) || 0;
    const created = await syncForUser(req.user, { day, time, tz });
    const unread = await Notification.countDocuments({ user: req.user._id, read: false });
    res.json({ created: created.length, unread });
  } catch (err) { next(err); }
};

exports.markRead = async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ message: 'Notification not found' });
    const n = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { read: true }, { new: true });
    if (!n) return res.status(404).json({ message: 'Notification not found' });
    res.json(n);
  } catch (err) { next(err); }
};

exports.readAll = async (req, res, next) => {
  try {
    await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    if (!validId(req.params.id)) return res.status(404).json({ message: 'Notification not found' });
    const r = await Notification.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!r.deletedCount) return res.status(404).json({ message: 'Notification not found' });
    res.json({ message: 'Deleted' });
  } catch (err) { next(err); }
};

// DELETE /api/notifications  -> clear all
exports.clear = async (req, res, next) => {
  try {
    await Notification.deleteMany({ user: req.user._id });
    res.json({ message: 'Notifications cleared' });
  } catch (err) { next(err); }
};
