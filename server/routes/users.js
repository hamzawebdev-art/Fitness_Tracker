const router = require('express').Router();
const { updateProfile, changePassword, updateGoals, updateSettings, deleteAccount } = require('../controllers/userController');
const { protect } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { cloudify } = require('../utils/cloud');

router.put('/profile', protect, upload.single('profilePicture'), cloudify, updateProfile);
router.put('/password', protect, changePassword);
router.put('/goals', protect, updateGoals);
router.put('/settings', protect, updateSettings);
router.delete('/me', protect, deleteAccount);

module.exports = router;
