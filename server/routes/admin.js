const router = require('express').Router();
const c = require('../controllers/adminController');
const { protect, adminOnly, mainAdminOnly, requirePerm } = require('../middleware/auth');
const access = require('../controllers/adminAccessController');

router.use(protect, adminOnly);
router.get('/stats', requirePerm('overview'), c.stats);
router.get('/users', requirePerm('users'), c.users);
router.patch('/users/:id', requirePerm('users'), c.updateUser);
router.delete('/users/:id', requirePerm('users'), c.deleteUser);
router.get('/tickets', requirePerm('tickets'), c.tickets);
router.get('/tickets/:id', requirePerm('tickets'), c.ticket);
router.post('/tickets/:id/reply', requirePerm('tickets'), c.replyTicket);
router.patch('/tickets/:id', requirePerm('tickets'), c.setTicketStatus);
const contact = require('../controllers/contactController');
router.get('/contact', requirePerm('contact'), contact.list);
router.patch('/contact/:id', requirePerm('contact'), contact.setStatus);
router.delete('/contact/:id', requirePerm('contact'), contact.remove);
router.get('/announcements', requirePerm('announcements'), c.announcements);
router.post('/announcements', requirePerm('announcements'), c.createAnnouncement);
router.patch('/announcements/:id', requirePerm('announcements'), c.updateAnnouncement);
router.delete('/announcements/:id', requirePerm('announcements'), c.deleteAnnouncement);

const foods = require('../controllers/foodController');
router.get('/foods', requirePerm('foods'), foods.list);
router.post('/foods', requirePerm('foods'), foods.create);
router.patch('/foods/:id', requirePerm('foods'), foods.update);
router.delete('/foods/:id', requirePerm('foods'), foods.remove);
router.post('/contact/:id/unblock', requirePerm('contact'), contact.unblock);

// Admin invitations and delegated admins: Main Admin only
router.get('/access', mainAdminOnly, access.overview);
router.post('/access/invites', mainAdminOnly, access.invite);
router.post('/access/invites/:id/confirm', mainAdminOnly, access.confirm);
router.post('/access/invites/:id/reject', mainAdminOnly, access.reject);
router.patch('/access/admins/:id', mainAdminOnly, access.updateAdmin);
router.delete('/access/admins/:id', mainAdminOnly, access.revoke);

module.exports = router;
