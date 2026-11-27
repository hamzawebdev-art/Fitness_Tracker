const router = require('express').Router();
const c = require('../controllers/supportController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.post('/', c.create);
router.get('/', c.mine);
router.get('/:id', c.get);
router.post('/:id/reply', c.reply);
router.patch('/:id/close', c.close);

module.exports = router;
