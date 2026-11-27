const router = require('express').Router();
const { activeAnnouncements } = require('../controllers/adminController');
const { protect } = require('../middleware/auth');

router.get('/active', protect, activeAnnouncements);

module.exports = router;
