const router = require('express').Router();
const c = require('../controllers/progressController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/series', c.series); // must be before /:id
router.route('/').get(c.list).post(c.create);
router.route('/:id').get(c.getOne).put(c.update).delete(c.remove);

module.exports = router;
