const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    username: {
      type: String, required: [true, 'Username is required'], unique: true,
      trim: true, lowercase: true, minlength: 3, maxlength: 30,
      match: [/^[a-z0-9_.]+$/, 'Username can only contain letters, numbers, _ and .'],
    },
    email: {
      type: String, required: [true, 'Email is required'], unique: true,
      trim: true, lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email'],
    },
    password: { type: String, required: true, minlength: 6, select: false },
    profilePicture: { type: String, default: '' },
    bio: { type: String, default: '', maxlength: 300 },
    age: { type: Number, min: 5, max: 120 },
    gender: { type: String, enum: ['male', 'female', 'other', ''], default: '' },
    height: { type: Number, min: 0 }, // cm
    weight: { type: Number, min: 0 }, // kg
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    isBlocked: { type: Boolean, default: false },
    delegatedAdmin: { type: Boolean, default: false }, // made admin through the invitation system (not a Main Admin)
    adminPermissions: { type: [String], default: [] }, // sections a delegated admin may open
    consentGiven: { type: Boolean, default: false }, // privacy / GDPR consent
    consentAt: { type: Date },
    isPublic: { type: Boolean, default: true }, // public/private profile (used in later phases)
    // Smart Plan inputs (see utils/planner.js)
    plan: {
      gender: String, age: Number, height: Number, weight: Number, targetWeight: Number,
      activity: String, pace: String, daysPerWeek: Number, experience: String, place: String,
    },
    // App settings (theme + notification preferences; reminders are delivered in the notifications module)
    settings: {
      theme: { type: String, enum: ['light', 'dark'], default: 'light' },
      units: {
        weight: { type: String, enum: ['kg', 'lb'], default: 'kg' },
        length: { type: String, enum: ['cm', 'in'], default: 'cm' },
      },
      notifications: {
        workoutReminder: { type: Boolean, default: true },
        mealReminder: { type: Boolean, default: true },
        goalAlerts: { type: Boolean, default: true },
        weeklySummary: { type: Boolean, default: true },
        reminderTime: { type: String, default: '18:00', match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM'] },
      },
    },
    goals: {
      dailyCalories: { type: Number, default: 2200, min: 0 },
      targetWeight: { type: Number, min: 0 }, // kg
      weeklyWorkouts: { type: Number, default: 3, min: 0 },
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.matchPassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

module.exports = mongoose.model('User', userSchema);
