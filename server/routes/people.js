const router = require('express').Router();
const c = require('../controllers/peopleController');
const { protect } = require('../middleware/auth');

router.use(protect);
router.get('/', c.search);
router.get('/me/following', c.following);
router.get('/me/followers', c.followers);
router.get('/:username', c.profile);
router.post('/:username/follow', c.follow);
router.delete('/:username/follow', c.unfollow);

module.exports = router;
