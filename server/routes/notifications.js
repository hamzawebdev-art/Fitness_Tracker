const router = require('express').Router();
const c = require('../controllers/notificationController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/', c.list);
router.post('/sync', c.sync);
router.post('/read-all', c.readAll);
router.delete('/', c.clear);
router.patch('/:id/read', c.markRead);
router.delete('/:id', c.remove);

module.exports = router;
