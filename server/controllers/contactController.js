const mongoose = require('mongoose');
const ContactMessage = require('../models/ContactMessage');
const User = require('../models/User');
const logger = require('../utils/logger');

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// POST /api/contact  (public: a blocked member cannot log in, so no token is needed)
exports.create = async (req, res, next) => {
  try {
    const b = req.body || {};
    if (b.website) return res.status(201).json({ message: 'Your message was sent. We will get back to you soon.' }); // hidden field filled in by bots: pretend success, save nothing
    const doc = await ContactMessage.create({
      name: String(b.name || ''), username: String(b.username || '').replace(/^@/, ''), email: String(b.email || ''),
      reason: ['blocked', 'account', 'other'].includes(b.reason) ? b.reason : 'blocked', message: String(b.message || ''),
    });
    logger.activity('public', 'CONTACT_MESSAGE', { id: doc._id });
    res.status(201).json({ message: 'Your message was sent. We will get back to you soon.' });
  } catch (err) {
    if (err.name === 'ValidationError') {
      const first = Object.values(err.errors)[0];
      const text = first.kind === 'minlength' ? `${first.path === 'message' ? 'Message' : 'Name'} is too short` : first.path === 'email' ? 'Please enter a valid email' : 'Please fill in all required fields';
      return res.status(400).json({ message: text });
    }
    next(err);
  }
};

// ---------- admin ----------
// GET /api/admin/contact?status=new|resolved&q=&page=
exports.list = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1), limit = Math.min(parseInt(req.query.limit) || 10, 50);
    const f = {};
    if (['new', 'resolved'].includes(req.query.status)) f.status = req.query.status;
    const q = String(req.query.q || '').trim().slice(0, 50);
    if (q) { const re = new RegExp(escapeRe(q), 'i'); f.$or = [{ name: re }, { username: re }, { email: re }, { message: re }]; }
    const [total, items, newCount] = await Promise.all([
      ContactMessage.countDocuments(f),
      ContactMessage.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      ContactMessage.countDocuments({ status: 'new' }),
    ]);
    // show the sender's account (matched by username or email) so the admin can unblock right away
    const names = [...new Set(items.map((m) => m.username).filter(Boolean))], emails = [...new Set(items.map((m) => m.email))];
    const users = await User.find({ $or: [{ username: { $in: names } }, { email: { $in: emails } }] }).select('username email name isBlocked role');
    const account = (m) => {
      const u = users.find((x) => (m.username && x.username === m.username) || x.email === m.email);
      return u ? { _id: u._id, username: u.username, name: u.name, isBlocked: !!u.isBlocked, role: u.role } : null;
    };
    res.json({ items: items.map((m) => ({ ...m, account: account(m) })), total, page, pages: Math.ceil(total / limit) || 1, newCount });
  } catch (err) { next(err); }
};

// PATCH /api/admin/contact/:id  { status }
exports.setStatus = async (req, res, next) => {
  try {
    if (!['new', 'resolved'].includes(req.body.status)) return res.status(400).json({ message: 'Invalid status' });
    const m = await ContactMessage.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
    if (!m) return res.status(404).json({ message: 'Message not found' });
    logger.activity(req.user._id, 'CONTACT_STATUS', { id: m._id, status: m.status });
    res.json(m);
  } catch (err) { next(err); }
};

// DELETE /api/admin/contact/:id
exports.remove = async (req, res, next) => {
  try {
    const m = await ContactMessage.findByIdAndDelete(req.params.id);
    if (!m) return res.status(404).json({ message: 'Message not found' });
    logger.activity(req.user._id, 'CONTACT_DELETED', { id: m._id });
    res.json({ message: 'Message deleted' });
  } catch (err) { next(err); }
};

// POST /api/admin/contact/:id/unblock  (admin with the Contact Support section)
exports.unblock = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Message not found' });
    const m = await ContactMessage.findById(req.params.id);
    if (!m) return res.status(404).json({ message: 'Message not found' });
    const or = [];
    if (m.username) or.push({ username: m.username });
    if (m.email) or.push({ email: m.email });
    const acc = or.length ? await User.findOne({ $or: or }) : null;
    if (!acc) return res.status(404).json({ message: 'No account matches this message' });
    if (acc.role === 'admin') return res.status(403).json({ message: 'Admin accounts cannot be changed from here' });
    acc.isBlocked = false; await acc.save();
    m.status = 'resolved'; await m.save();
    logger.activity(req.user._id, `ADMIN_UNBLOCK_VIA_CONTACT ${acc.username}`);
    res.json({ message: `@${acc.username} unblocked` });
  } catch (err) { next(err); }
};
