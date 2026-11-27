const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { register, login, me } = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { cloudify } = require('../utils/cloud');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 50,
  message: { message: 'Too many attempts, try again later' },
});

router.post('/register', limiter, upload.single('profilePicture'), cloudify, register);
router.post('/login', limiter, login);
router.get('/me', protect, me);

module.exports = router;
