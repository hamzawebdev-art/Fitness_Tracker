// Creates the admin account (run once: npm run seed)
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const email = (process.env.ADMIN_EMAIL || 'admin@fitness.com').toLowerCase();
  const exists = await User.findOne({ email });
  if (exists) {
    console.log('Admin already exists:', email);
  } else {
    await User.create({
      name: 'Administrator', username: 'admin', email,
      password: process.env.ADMIN_PASSWORD || 'Admin@12345',
      role: 'admin', consentGiven: true, consentAt: new Date(),
    });
    console.log('Admin created ->', email, '/', process.env.ADMIN_PASSWORD || 'Admin@12345');
  }
  await mongoose.disconnect();
})();
