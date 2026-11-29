const jwt = require('jsonwebtoken');
const User = require('../models/User');
const logger = require('../utils/logger');
const { isMainAdmin, permsOf } = require('../utils/permissions');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });

const publicUser = (u) => ({
  _id: u._id, name: u.name, username: u.username, email: u.email,
  profilePicture: u.profilePicture, bio: u.bio, age: u.age, gender: u.gender,
  height: u.height, weight: u.weight, role: u.role, isPublic: u.isPublic,
  isMainAdmin: isMainAdmin(u), permissions: permsOf(u),
  goals: {
    dailyCalories: u.goals?.dailyCalories ?? 2200,
    targetWeight: u.goals?.targetWeight ?? null,
    weeklyWorkouts: u.goals?.weeklyWorkouts ?? 3,
  },
  settings: {
    theme: u.settings?.theme || 'light',
    units: { weight: u.settings?.units?.weight || 'kg', length: u.settings?.units?.length || 'cm' },
    notifications: {
      workoutReminder: u.settings?.notifications?.workoutReminder ?? true,
      mealReminder: u.settings?.notifications?.mealReminder ?? true,
      goalAlerts: u.settings?.notifications?.goalAlerts ?? true,
      weeklySummary: u.settings?.notifications?.weeklySummary ?? true,
      reminderTime: u.settings?.notifications?.reminderTime || '18:00',
    },
  },
  createdAt: u.createdAt,
});

exports.register = async (req, res, next) => {
  try {
    const { name, username, email, password, consent } = req.body;
    if (!name || !username || !email || !password)
      return res.status(400).json({ message: 'Name, username, email and password are required' });
    if (String(password).length < 6)
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    if (!consent || consent === 'false')
      return res.status(400).json({ message: 'You must accept the privacy policy to register' });

    const user = await User.create({
      name, username, email, password,
      role: 'user', // role can never be set from the public form
      consentGiven: true, consentAt: new Date(),
      profilePicture: req.file ? (req.file.url || `/uploads/${req.file.filename}`) : '',
    });

    logger.activity(user._id, 'REGISTER');
    res.status(201).json({ token: signToken(user._id), user: publicUser(user) });
  } catch (err) { next(err); }
};

exports.login = async (req, res, next) => {
  try {
    const { identifier, password } = req.body; // username or email
    if (!identifier || !password)
      return res.status(400).json({ message: 'Username/email and password are required' });

    const id = String(identifier).trim().toLowerCase();
    const user = await User.findOne({ $or: [{ email: id }, { username: id }] }).select('+password');
    if (!user || !(await user.matchPassword(password))) {
      logger.activity('unknown', 'LOGIN_FAILED', { identifier: id });
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    if (user.isBlocked) return res.status(403).json({ message: 'Your account has been blocked. Contact support.' });

    logger.activity(user._id, 'LOGIN');
    res.json({ token: signToken(user._id), user: publicUser(user) });
  } catch (err) { next(err); }
};

exports.me = (req, res) => res.json({ user: publicUser(req.user) });
exports.publicUser = publicUser;
