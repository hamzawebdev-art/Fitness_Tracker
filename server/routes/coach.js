const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const c = require('../controllers/coachController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.use(rateLimit({
  windowMs: 10 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 40,
  keyGenerator: (req) => String(req.user._id),
  message: { message: 'Too many messages. Please wait a few minutes.' },
}));
router.post('/chat', c.chat);
router.post('/confirm', c.confirm);
router.post('/undo', c.undo);

module.exports = router;
