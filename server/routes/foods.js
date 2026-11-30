const router = require('express').Router();
const { protect } = require('../middleware/auth');
const { list } = require('../controllers/foodController');
router.get('/', protect, list);
module.exports = router;
