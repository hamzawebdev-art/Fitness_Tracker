// Main Admin side of the Admin Invitation System
const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const AdminInvite = require('../models/AdminInvite');
const Notification = require('../models/Notification');
const { sendMail } = require('../utils/mailer');
const { PERMISSIONS, cleanPerms } = require('../utils/permissions');
const logger = require('../utils/logger');

const INVITE_HOURS = 48;
const valid = (id) => mongoose.isValidObjectId(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clientBase = () => (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/$/, '');
const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
exports.hashToken = hashToken;

const row = (i) => ({
  _id: i._id, status: i.status, createdAt: i.createdAt, expiresAt: i.expiresAt, verifiedAt: i.verifiedAt,
  user: i.user && { _id: i.user._id, name: i.user.name, username: i.user.username, email: i.user.email, profilePicture: i.user.profilePicture || '' },
});
const adminRow = (u) => ({ _id: u._id, name: u.name, username: u.username, email: u.email, profilePicture: u.profilePicture || '', permissions: u.adminPermissions || [], since: u.updatedAt });

// GET /api/admin/access
exports.overview = async (req, res, next) => {
  try {
    await AdminInvite.updateMany({ status: { $in: ['sent', 'verified'] }, expiresAt: { $lt: new Date() } }, { status: 'cancelled' });
    const [invites, admins] = await Promise.all([
      AdminInvite.find({ status: { $in: ['sent', 'verified'] } }).sort({ createdAt: -1 }).populate('user', 'name username email profilePicture'),
      User.find({ role: 'admin', delegatedAdmin: true }).sort({ updatedAt: -1 }),
    ]);
    const list = invites.filter((i) => i.user).map(row);
    res.json({ permissions: PERMISSIONS, requests: list.filter((i) => i.status === 'verified'), pending: list.filter((i) => i.status === 'sent'), admins: admins.map(adminRow) });
  } catch (err) { next(err); }
};

// POST /api/admin/access/invites  { userId }   -> the e-mail is ALWAYS read from the user record, never from the request
exports.invite = async (req, res, next) => {
  try {
    const { userId } = req.body || {};
    if (!valid(userId)) return res.status(404).json({ message: 'User not found' });
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'admin') return res.status(400).json({ message: 'This user is already an admin' });
    if (user.isBlocked) return res.status(400).json({ message: 'Unblock this user first' });

    await AdminInvite.updateMany({ user: user._id, status: { $in: ['sent', 'verified'] } }, { status: 'cancelled' });
    const token = crypto.randomBytes(32).toString('hex');
    const inv = await AdminInvite.create({
      user: user._id, email: user.email, tokenHash: hashToken(token), invitedBy: req.user._id,
      expiresAt: new Date(Date.now() + INVITE_HOURS * 3600e3),
    });
    const link = `${clientBase()}/admin-invite/${token}`;
    try {
      await sendMail({
        to: user.email,
        subject: 'FitTrack: you are invited to become an admin',
        text: `Hello ${user.name},\n\nThe Main Admin of FitTrack has invited you to become an admin.\nOpen this link to verify your email (valid for ${INVITE_HOURS} hours):\n${link}\n\nIf you did not expect this, ignore this email.`,
        html: `<p>Hello ${esc(user.name)},</p><p>The Main Admin of FitTrack has invited you to become an admin.</p><p><a href="${esc(link)}">Verify and accept the invitation</a><br><small>Valid for ${INVITE_HOURS} hours.</small></p><p>If you did not expect this, ignore this email.</p>`,
      });
    } catch (e) {
      await AdminInvite.deleteOne({ _id: inv._id });
      logger.error?.('invite mail failed', e.message);
      return res.status(503).json({ message: 'Could not send the email. Check the SMTP settings and try again.' });
    }
    logger.activity(req.user._id, `ADMIN_INVITE_SENT ${user.username}`);
    res.status(201).json({ message: `Invitation sent to ${user.email}`, invite: row({ ...inv.toObject(), user }) });
  } catch (err) { next(err); }
};

// POST /api/admin/access/invites/:id/confirm  { permissions: [...] }
exports.confirm = async (req, res, next) => {
  try {
    if (!valid(req.params.id)) return res.status(404).json({ message: 'Request not found' });
    const perms = cleanPerms(req.body?.permissions);
    if (!perms || perms.length === 0) return res.status(400).json({ message: 'Choose at least one section' });
    if (perms.some((p) => !PERMISSIONS.includes(p))) return res.status(400).json({ message: 'Unknown permission' });
    const inv = await AdminInvite.findById(req.params.id);
    if (!inv || inv.status !== 'verified') return res.status(400).json({ message: 'This request is not waiting for confirmation' });
    if (inv.expiresAt < new Date()) { inv.status = 'cancelled'; await inv.save(); return res.status(400).json({ message: 'This invitation has expired' }); }
    const user = await User.findById(inv.user);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.email !== inv.email) return res.status(409).json({ message: 'The registered email changed. Send a new invitation.' });
    if (user.role === 'admin') return res.status(400).json({ message: 'This user is already an admin' });
    if (user.isBlocked) return res.status(400).json({ message: 'Unblock this user first' });

    user.role = 'admin'; user.delegatedAdmin = true; user.adminPermissions = perms; await user.save();
    inv.status = 'confirmed'; inv.permissions = perms; inv.confirmedAt = new Date(); await inv.save();
    await Notification.create({ user: user._id, type: 'system', title: 'You are now an admin', message: 'The Main Admin approved your request. Open the Admin panel from the menu.', key: `admin-grant:${inv._id}` }).catch(() => {});
    logger.activity(req.user._id, `ADMIN_GRANTED ${user.username} [${perms.join(',')}]`);
    res.json({ message: `${user.name} is now an admin`, admin: adminRow(user) });
  } catch (err) { next(err); }
};

// POST /api/admin/access/invites/:id/reject   (also cancels a pending invitation)
exports.reject = async (req, res, next) => {
  try {
    if (!valid(req.params.id)) return res.status(404).json({ message: 'Request not found' });
    const inv = await AdminInvite.findById(req.params.id);
    if (!inv || !['sent', 'verified'].includes(inv.status)) return res.status(400).json({ message: 'Nothing to cancel' });
    inv.status = inv.status === 'verified' ? 'rejected' : 'cancelled'; inv.otpHash = ''; await inv.save();
    logger.activity(req.user._id, 'ADMIN_INVITE_CLOSED');
    res.json({ message: 'Done' });
  } catch (err) { next(err); }
};

const delegated = async (req, res) => {
  if (!valid(req.params.id)) { res.status(404).json({ message: 'Admin not found' }); return null; }
  const u = await User.findById(req.params.id);
  if (!u || u.role !== 'admin' || !u.delegatedAdmin) { res.status(404).json({ message: 'Admin not found' }); return null; }
  return u;
};

// PATCH /api/admin/access/admins/:id  { permissions }
exports.updateAdmin = async (req, res, next) => {
  try {
    const u = await delegated(req, res); if (!u) return;
    const perms = cleanPerms(req.body?.permissions);
    if (!perms || perms.length === 0) return res.status(400).json({ message: 'Choose at least one section (or remove the admin)' });
    if (perms.some((p) => !PERMISSIONS.includes(p))) return res.status(400).json({ message: 'Unknown permission' });
    u.adminPermissions = perms; await u.save();
    logger.activity(req.user._id, `ADMIN_PERMS ${u.username} [${perms.join(',')}]`);
    res.json(adminRow(u));
  } catch (err) { next(err); }
};

// DELETE /api/admin/access/admins/:id   -> back to a normal user
exports.revoke = async (req, res, next) => {
  try {
    const u = await delegated(req, res); if (!u) return;
    u.role = 'user'; u.delegatedAdmin = false; u.adminPermissions = []; await u.save();
    logger.activity(req.user._id, `ADMIN_REVOKED ${u.username}`);
    res.json({ message: `${u.name} is a normal user again` });
  } catch (err) { next(err); }
};
