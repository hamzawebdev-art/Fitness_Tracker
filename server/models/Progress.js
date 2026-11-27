const mongoose = require('mongoose');

const cm = { type: Number, min: [10, 'Measurement is too small'], max: [300, 'Measurement is too large'] };

const progressSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: [true, 'Date is required'], match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'] },
    weight: { type: Number, min: [20, 'Weight must be at least 20 kg'], max: [500, 'Weight must be at most 500 kg'] }, // kg
    bodyFat: { type: Number, min: [1, 'Body fat must be 1-70%'], max: [70, 'Body fat must be 1-70%'] }, // %
    measurements: { chest: cm, waist: cm, hips: cm, arms: cm, thighs: cm }, // cm
    performance: [
      {
        name: { type: String, required: [true, 'Metric name is required'], trim: true, maxlength: 60 },
        value: { type: Number, required: [true, 'Metric value is required'] },
        unit: { type: String, trim: true, default: '', maxlength: 15 },
      },
    ],
    notes: { type: String, default: '', maxlength: 300 },
  },
  { timestamps: true }
);

progressSchema.index({ user: 1, date: -1 });

module.exports = mongoose.model('Progress', progressSchema);
