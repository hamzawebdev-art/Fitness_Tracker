const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { create } = require('../controllers/contactController');

// public form: at most 5 messages per hour from one address (stops spam)
const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : 5,
  message: { message: 'Too many messages. Please try again later.' },
});

router.post('/', limiter, create);

module.exports = router;
