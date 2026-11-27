// Deletes a user and everything that belongs to them (used by "delete my account" and by admins)
const fs = require('fs');
const path = require('path');
const Workout = require('../models/Workout');
const Meal = require('../models/Meal');
const Progress = require('../models/Progress');
const Water = require('../models/Water');
const Follow = require('../models/Follow');
const Notification = require('../models/Notification');
const Ticket = require('../models/Ticket');

module.exports = async function removeUser(user) {
  await Promise.all([
    Workout.deleteMany({ user: user._id }),
    Meal.deleteMany({ user: user._id }),
    Progress.deleteMany({ user: user._id }),
    Water.deleteMany({ user: user._id }),
    Ticket.deleteMany({ user: user._id }),
    Follow.deleteMany({ $or: [{ follower: user._id }, { following: user._id }] }),
    Notification.deleteMany({ user: user._id }),
    Notification.deleteMany({ key: `f:${user._id}` }), // "started following you" notices about this user
  ]);
  require('./cloud').removeCloud(user.profilePicture);
  if (user.profilePicture && user.profilePicture.startsWith('/uploads/')) {
    fs.unlink(path.join(__dirname, '..', user.profilePicture), () => {});
  }
  await user.deleteOne();
};
