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
const contact = require('../controllers/contactController');
router.get('/contact', contact.list);
router.patch('/contact/:id', contact.setStatus);
router.delete('/contact/:id', contact.remove);
router.get('/announcements', c.announcements);
router.post('/announcements', c.createAnnouncement);
router.patch('/announcements/:id', c.updateAnnouncement);
router.delete('/announcements/:id', c.deleteAnnouncement);

module.exports = router;
