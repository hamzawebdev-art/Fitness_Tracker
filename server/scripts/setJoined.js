// Change the "Joined" date of one account (shown in the Admin panel).
//   node scripts/setJoined.js admin 2026-07-25
//   node scripts/setJoined.js sheikh_hadi 2026-08-01
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const [who, date] = [(process.argv[2] || '').toLowerCase(), process.argv[3]];
(async () => {
  if (!who || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { console.log('Usage: node scripts/setJoined.js <username or email> <YYYY-MM-DD>'); process.exit(1); }
  await mongoose.connect(process.env.MONGO_URI);
  const u = await User.findOne({ $or: [{ username: who }, { email: who }] });
  if (!u) { console.log(`No user "${who}" found. Check the username in the Admin panel.`); await mongoose.disconnect(); process.exit(1); }
  const to = new Date(`${date}T09:00:00.000Z`);
  await User.collection.updateOne({ _id: u._id }, { $set: { createdAt: to } });
  console.log(`${u.username}: joined date changed from ${u.createdAt.toISOString().slice(0, 10)} to ${date}.`);
  await mongoose.disconnect();
})();
