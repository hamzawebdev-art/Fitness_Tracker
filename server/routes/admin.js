const router = require('express').Router();
const c = require('../controllers/adminController');
const { protect, adminOnly } = require('../middleware/auth');

router.use(protect, adminOnly);
router.get('/stats', c.stats);
router.get('/users', c.users);
router.patch('/users/:id', c.updateUser);
router.delete('/users/:id', c.deleteUser);
router.get('/tickets', c.tickets);
router.get('/tickets/:id', c.ticket);
router.post('/tickets/:id/reply', c.replyTicket);
router.patch('/tickets/:id', c.setTicketStatus);
router.get('/announcements', c.announcements);
router.post('/announcements', c.createAnnouncement);
router.patch('/announcements/:id', c.updateAnnouncement);
router.delete('/announcements/:id', c.deleteAnnouncement);

module.exports = router;
