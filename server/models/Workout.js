const mongoose = require('mongoose');

const exerciseSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Exercise name is required'], trim: true },
    sets: { type: Number, min: 0, default: 0 },
    reps: { type: Number, min: 0, default: 0 },
    weight: { type: Number, min: 0, default: 0 }, // kg
    notes: { type: String, default: '', maxlength: 300 },
  },
  { _id: true }
);

const workoutSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: [true, 'Workout title is required'], trim: true, maxlength: 100 },
    category: {
      type: String,
      enum: ['strength', 'cardio', 'flexibility', 'hiit', 'sports', 'other'],
      default: 'strength',
    },
    tags: [{ type: String, trim: true, lowercase: true }],
    exercises: {
      type: [exerciseSchema],
      validate: [(v) => v.length > 0, 'Add at least one exercise'],
    },
    notes: { type: String, default: '', maxlength: 500 },
    // planned day of the routine (e.g. Monday) - optional
    dayOfWeek: { type: String, enum: ['', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], default: '' },
    // completion tracking (used by dashboard / notifications in later phases)
    completed: { type: Boolean, default: false },
    archived: { type: Boolean, default: false }, // history copy made by the weekly reset (hidden from the list)
    completedAt: { type: Date },
    scheduledDate: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

workoutSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('Workout', workoutSchema);
