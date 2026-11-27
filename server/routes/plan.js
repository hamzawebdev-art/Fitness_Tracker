const router = require('express').Router();
const c = require('../controllers/planController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.route('/').get(c.get).put(c.save);
router.post('/apply-goals', c.applyGoals);
router.post('/create-workouts', c.createWorkouts);

module.exports = router;
