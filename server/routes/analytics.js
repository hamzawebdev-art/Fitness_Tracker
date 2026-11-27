const router = require('express').Router();
const { range, monthly, exercises } = require('../controllers/analyticsController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/', range);
router.get('/monthly', monthly);
router.get('/exercises', exercises);

module.exports = router;
