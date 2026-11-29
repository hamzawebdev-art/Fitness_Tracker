const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const c = require('../controllers/adminInviteController');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: process.env.NODE_ENV === 'test' ? 1000 : 40, message: { message: 'Too many requests. Try again later.' } });
router.use(limiter);
router.get('/:token', c.info);
router.post('/:token/send-otp', c.sendOtp);
router.post('/:token/verify-otp', c.verifyOtp);

module.exports = router;
