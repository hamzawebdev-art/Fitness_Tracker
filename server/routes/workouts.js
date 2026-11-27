const router = require('express').Router();
const c = require('../controllers/workoutController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.route('/').get(c.list).post(c.create);
router.route('/:id').get(c.getOne).put(c.update).delete(c.remove);
router.patch('/:id/complete', c.toggleComplete);

module.exports = router;
