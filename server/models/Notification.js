const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['workout_reminder', 'meal_reminder', 'goal', 'weekly_summary', 'follow', 'system'], required: true },
    title: { type: String, required: true, maxlength: 120 },
    message: { type: String, default: '', maxlength: 400 },
    link: { type: String, default: '', maxlength: 120 }, // in-app route to open
    key: { type: String, required: true }, // dedupe key, e.g. "wr:2026-11-09" -> the same reminder is never created twice
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);
notificationSchema.index({ user: 1, key: 1 }, { unique: true });

module.exports = mongoose.model('Notification', notificationSchema);
