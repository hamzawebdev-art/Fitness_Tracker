const router = require('express').Router();
const c = require('../controllers/waterController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.route('/').get(c.get).put(c.update);

module.exports = router;
