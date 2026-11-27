const router = require('express').Router();
const c = require('../controllers/mealController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/summary', c.summary); // must be before /:id
router.route('/').get(c.list).post(c.create);
router.route('/:id').get(c.getOne).put(c.update).delete(c.remove);

module.exports = router;
