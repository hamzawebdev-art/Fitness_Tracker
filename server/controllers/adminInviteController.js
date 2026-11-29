// Public side of the invitation: the invited user opens the link, asks for an OTP, verifies it.
const crypto = require('crypto');
const User = require('../models/User');
const AdminInvite = require('../models/AdminInvite');
const { sendMail } = require('../utils/mailer');
const { hashToken } = require('./adminAccessController');
const logger = require('../utils/logger');

const OTP_MINUTES = 10, COOLDOWN_S = 60, MAX_SENDS = 5, MAX_TRIES = 5;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mask = (e) => { const [a, d] = String(e).split('@'); return `${a.slice(0, 2)}${'*'.repeat(Math.max(a.length - 2, 1))}@${d}`; };
const otpHash = (inv, otp) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${inv._id}:${inv.user}:${inv.email}:${otp}`).digest('hex');
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const dead = (res) => res.status(404).json({ message: 'This invitation link is not valid or has expired.' });

// loads the invitation for a token; the user record must still match the invitation exactly
const load = async (token) => {
  if (!/^[a-f0-9]{64}$/.test(String(token))) return null;
  const inv = await AdminInvite.findOne({ tokenHash: hashToken(token) });
  if (!inv || !['sent', 'verified'].includes(inv.status) || inv.expiresAt < new Date()) return null;
  const user = await User.findById(inv.user);
  if (!user || user.email !== inv.email || user.role === 'admin' || user.isBlocked) return null;
  return { inv, user };
};

exports.info = async (req, res, next) => {
  try {
    const f = await load(req.params.token); if (!f) return dead(res);
    res.json({ status: f.inv.status, name: f.user.name, email: mask(f.inv.email) });
  } catch (err) { next(err); }
};

exports.sendOtp = async (req, res, next) => {
  try {
    const f = await load(req.params.token); if (!f) return dead(res);
    const { inv, user } = f;
    if (inv.status === 'verified') return res.status(400).json({ message: 'Already verified. Waiting for the Main Admin.' });
    if (inv.otpSentAt && Date.now() - inv.otpSentAt.getTime() < COOLDOWN_S * 1000)
      return res.status(429).json({ message: `Please wait ${COOLDOWN_S} seconds before asking for a new code.` });
    if (inv.otpSendCount >= MAX_SENDS) return res.status(429).json({ message: 'Too many codes requested. Ask the Main Admin for a new invitation.' });

    const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    const before = { otpHash: inv.otpHash, otpExpires: inv.otpExpires, otpSentAt: inv.otpSentAt, otpAttempts: inv.otpAttempts, otpSendCount: inv.otpSendCount };
    inv.otpHash = otpHash(inv, otp); inv.otpExpires = new Date(Date.now() + OTP_MINUTES * 60e3);
    inv.otpSentAt = new Date(); inv.otpAttempts = 0; inv.otpSendCount += 1;
    await inv.save();
    try {
      // recipient = the registered e-mail from the user record (same record the invitation belongs to)
      await sendMail({
        to: user.email,
        subject: 'FitTrack: your verification code',
        text: `Your FitTrack admin verification code is ${otp}. It expires in ${OTP_MINUTES} minutes. If you did not ask for it, ignore this email.`,
        html: `<p>Hello ${esc(user.name)},</p><p>Your FitTrack admin verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${otp}</p><p>It expires in ${OTP_MINUTES} minutes. If you did not ask for it, ignore this email.</p>`,
      });
    } catch (e) {
      Object.assign(inv, before); await inv.save();
      return res.status(503).json({ message: 'Could not send the email. Please try again later.' });
    }
    logger.activity(user._id, 'ADMIN_OTP_SENT');
    res.json({ message: `A 6-digit code was sent to ${mask(user.email)}`, cooldown: COOLDOWN_S });
  } catch (err) { next(err); }
};

exports.verifyOtp = async (req, res, next) => {
  try {
    const f = await load(req.params.token); if (!f) return dead(res);
    const { inv, user } = f;
    if (inv.status === 'verified') return res.json({ status: 'verified' });
    const code = String(req.body?.otp || '').trim();
    if (!/^\d{6}$/.test(code)) return res.status(400).json({ message: 'Enter the 6-digit code' });
    if (!inv.otpHash || !inv.otpExpires || inv.otpExpires < new Date()) return res.status(400).json({ message: 'The code expired. Send a new one.' });
    if (inv.otpAttempts >= MAX_TRIES) { inv.otpHash = ''; await inv.save(); return res.status(429).json({ message: 'Too many wrong tries. Send a new code.' }); }
    if (!same(inv.otpHash, otpHash(inv, code))) {
      inv.otpAttempts += 1; await inv.save();
      return res.status(400).json({ message: `Wrong code. ${Math.max(MAX_TRIES - inv.otpAttempts, 0)} tries left.` });
    }
    inv.status = 'verified'; inv.verifiedAt = new Date(); inv.otpHash = ''; await inv.save();
    logger.activity(user._id, 'ADMIN_OTP_VERIFIED');
    res.json({ status: 'verified' });
  } catch (err) { next(err); }
};
