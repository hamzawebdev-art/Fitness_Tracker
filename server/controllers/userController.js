const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const User = require('../models/User');
const removeUser = require('../utils/removeUser');
const logger = require('../utils/logger');
const { publicUser } = require('./authController');

const { removeCloud } = require('../utils/cloud');
const removeOldPicture = (p) => {
  removeCloud(p);
  if (!p || !p.startsWith('/uploads/')) return;
  fs.unlink(path.join(__dirname, '..', p), () => {});
};

exports.updateProfile = async (req, res, next) => {
  try {
    const allowed = ['name', 'bio', 'age', 'gender', 'height', 'weight', 'isPublic', 'email'];
    const user = req.user;
    allowed.forEach((f) => {
      if (req.body[f] !== undefined && req.body[f] !== '') user[f] = req.body[f];
    });
    if (req.file) {
      removeOldPicture(user.profilePicture);
      user.profilePicture = req.file.url || `/uploads/${req.file.filename}`;
    }
    await user.save();
    logger.activity(user._id, 'PROFILE_UPDATED');
    res.json({ user: publicUser(user) });
  } catch (err) { next(err); }
};

exports.changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword)
      return res.status(400).json({ message: 'Current and new password are required' });
    if (String(newPassword).length < 6)
      return res.status(400).json({ message: 'New password must be at least 6 characters' });

    const user = await User.findById(req.user._id).select('+password');
    if (!(await bcrypt.compare(currentPassword, user.password)))
      return res.status(400).json({ message: 'Current password is incorrect' });

    user.password = newPassword;
    await user.save();
    logger.activity(user._id, 'PASSWORD_CHANGED');
    res.json({ message: 'Password updated' });
  } catch (err) { next(err); }
};

// PUT /api/users/goals  { dailyCalories, targetWeight, weeklyWorkouts }
exports.updateGoals = async (req, res, next) => {
  try {
    const { dailyCalories, targetWeight, weeklyWorkouts } = req.body;
    const check = (v, min, max, label) => {
      const n = Number(v);
      if (Number.isNaN(n) || n < min || n > max) {
        const e = new Error(`${label} must be between ${min} and ${max}`);
        e.status = 400;
        throw e;
      }
      return n;
    };
    const empty = (v) => v === undefined || v === null || v === '';
    const u = req.user;
    if (!empty(dailyCalories)) u.goals.dailyCalories = check(dailyCalories, 800, 10000, 'Daily calories');
    if (!empty(weeklyWorkouts)) u.goals.weeklyWorkouts = check(weeklyWorkouts, 1, 14, 'Weekly workouts');
    if (targetWeight === null || targetWeight === '') u.goals.targetWeight = undefined;
    else if (targetWeight !== undefined) u.goals.targetWeight = check(targetWeight, 20, 500, 'Target weight');
    await u.save();
    logger.activity(u._id, 'GOALS_UPDATED');
    res.json({ user: publicUser(u) });
  } catch (err) { next(err); }
};

// PUT /api/users/settings  { theme, notifications: { workoutReminder, mealReminder, goalAlerts, weeklySummary, reminderTime } }
exports.updateSettings = async (req, res, next) => {
  try {
    const { theme, notifications, units } = req.body || {};
    const u = req.user;
    const bad = (msg) => { const e = new Error(msg); e.status = 400; throw e; };
    if (theme !== undefined) {
      if (!['light', 'dark'].includes(theme)) bad('Theme must be light or dark');
      u.settings.theme = theme;
    }
    if (units !== undefined) {
      if (typeof units !== 'object' || units === null) bad('Invalid units');
      if (units.weight !== undefined) {
        if (!['kg', 'lb'].includes(units.weight)) bad('Weight unit must be kg or lb');
        u.settings.units.weight = units.weight;
      }
      if (units.length !== undefined) {
        if (!['cm', 'in'].includes(units.length)) bad('Length unit must be cm or in');
        u.settings.units.length = units.length;
      }
    }
    if (notifications !== undefined) {
      if (typeof notifications !== 'object' || notifications === null) bad('Invalid notification settings');
      ['workoutReminder', 'mealReminder', 'goalAlerts', 'weeklySummary'].forEach((k) => {
        if (notifications[k] !== undefined) {
          if (typeof notifications[k] !== 'boolean') bad(`${k} must be true or false`);
          u.settings.notifications[k] = notifications[k];
        }
      });
      if (notifications.reminderTime !== undefined) {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(notifications.reminderTime)) bad('Reminder time must be HH:MM (24-hour)');
        u.settings.notifications.reminderTime = notifications.reminderTime;
      }
    }
    await u.save();
    logger.activity(u._id, 'SETTINGS_UPDATED');
    res.json({ user: publicUser(u) });
  } catch (err) { next(err); }
};

// DELETE /api/users/me  { password }  - removes the account and all of its data
exports.deleteAccount = async (req, res, next) => {
  try {
    const { password } = req.body || {};
    if (!password) return res.status(400).json({ message: 'Enter your password to delete your account' });
    const user = await User.findById(req.user._id).select('+password');
    if (user.role === 'admin') return res.status(403).json({ message: 'Admin accounts cannot be deleted here' });
    if (!(await bcrypt.compare(password, user.password))) return res.status(400).json({ message: 'Password is incorrect' });

    await removeUser(user);
    logger.activity(user._id, 'ACCOUNT_DELETED');
    res.json({ message: 'Your account and data have been deleted' });
  } catch (err) { next(err); }
};
