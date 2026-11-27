// Vercel entry point: the same Express app, run as a serverless function.
require('dotenv').config();
const mongoose = require('mongoose');
const app = require('../app');

let connecting = null; // the database connection is re-used between requests while the function is warm

module.exports = async (req, res) => {
  if (!process.env.JWT_SECRET || !process.env.MONGO_URI) {
    return res.status(500).json({ message: 'Server is not configured (MONGO_URI / JWT_SECRET missing)' });
  }
  if (mongoose.connection.readyState !== 1) {
    try {
      connecting = connecting || mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
      await connecting;
    } catch (err) {
      connecting = null;
      console.error('DB connection failed:', err.message);
      return res.status(500).json({ message: 'Database connection failed' });
    }
  }
  return app(req, res);
};
