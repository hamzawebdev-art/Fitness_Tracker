const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { isMainAdmin, permsOf } = require('../utils/permissions');

const protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.split(' ')[1] : null;
    if (!token) return res.status(401).json({ message: 'Not authorized, token missing' });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (!user) return res.status(401).json({ message: 'User no longer exists' });
    if (user.isBlocked) return res.status(403).json({ message: 'Your account has been blocked. Contact support.' });

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Not authorized, token invalid or expired' });
  }
};

const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') return next();
  return res.status(403).json({ message: 'Admin access only' });
};

// Only the Main Admin (admin who is not a delegated admin)
const mainAdminOnly = (req, res, next) => {
  if (isMainAdmin(req.user)) return next();
  return res.status(403).json({ message: 'Only the Main Admin can do this' });
};

// A delegated admin may use only the sections assigned to them (checked on every request, from the database)
const requirePerm = (key) => (req, res, next) => {
  if (req.user && permsOf(req.user).includes(key)) return next();
  return res.status(403).json({ message: 'You do not have permission for this section' });
};

module.exports = { protect, adminOnly, mainAdminOnly, requirePerm };
