const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');
const logger = require('../utils/logger');

const CATEGORIES = ['bug', 'question', 'account', 'feedback', 'other'];
const validId = (id) => mongoose.Types.ObjectId.isValid(id);
const str = (v) => (typeof v === 'string' ? v.trim() : '');

const summary = (t) => ({
  _id: t._id, subject: t.subject, category: t.category, status: t.status, rating: t.rating,
  replies: t.replies.length, createdAt: t.createdAt, updatedAt: t.updatedAt,
});

// POST /api/support  { subject, category, message, rating? }
exports.create = async (req, res, next) => {
  try {
    const subject = str(req.body.subject), message = str(req.body.message);
    const category = CATEGORIES.includes(req.body.category) ? req.body.category : 'question';
    if (subject.length < 3 || subject.length > 100) return res.status(400).json({ message: 'Subject must be 3-100 characters' });
    if (message.length < 5 || message.length > 2000) return res.status(400).json({ message: 'Message must be 5-2000 characters' });
    const data = { user: req.user._id, subject, category, message };
    if (category === 'feedback' && req.body.rating !== undefined && req.body.rating !== '') {
      const r = Number(req.body.rating);
      if (!Number.isInteger(r) || r < 1 || r > 5) return res.status(400).json({ message: 'Rating must be 1 to 5' });
      data.rating = r;
    }
    // simple spam guard
    if ((await Ticket.countDocuments({ user: req.user._id, status: { $in: ['open', 'in_progress'] } })) >= 10) {
      return res.status(400).json({ message: 'You already have 10 open tickets. Please wait for replies or close some.' });
    }
    const t = await Ticket.create(data);
    logger.activity(req.user._id, 'TICKET_CREATED');
    res.status(201).json(t);
  } catch (err) { next(err); }
};

// GET /api/support  - my tickets
exports.mine = async (req, res, next) => {
  try {
    const items = await Ticket.find({ user: req.user._id }).sort({ updatedAt: -1 }).limit(100);
    res.json({ items: items.map(summary) });
  } catch (err) { next(err); }
};

const own = async (req, res) => {
  if (!validId(req.params.id)) { res.status(404).json({ message: 'Ticket not found' }); return null; }
  const t = await Ticket.findOne({ _id: req.params.id, user: req.user._id });
  if (!t) { res.status(404).json({ message: 'Ticket not found' }); return null; }
  return t;
};

// GET /api/support/:id
exports.get = async (req, res, next) => {
  try { const t = await own(req, res); if (t) res.json(t); } catch (err) { next(err); }
};

// POST /api/support/:id/reply  { message }
exports.reply = async (req, res, next) => {
  try {
    const t = await own(req, res); if (!t) return;
    if (t.status === 'closed') return res.status(400).json({ message: 'This ticket is closed' });
    const message = str(req.body.message);
    if (message.length < 1 || message.length > 2000) return res.status(400).json({ message: 'Reply must be 1-2000 characters' });
    t.replies.push({ author: req.user._id, role: 'user', message });
    if (t.status === 'resolved') t.status = 'open'; // the user answered again, so it is open again
    await t.save();
    res.json(t);
  } catch (err) { next(err); }
};

// PATCH /api/support/:id/close
exports.close = async (req, res, next) => {
  try {
    const t = await own(req, res); if (!t) return;
    t.status = 'closed'; await t.save();
    res.json(t);
  } catch (err) { next(err); }
};
