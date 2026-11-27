const mongoose = require('mongoose');

// One document per user per day: how many glasses of water were drunk.
const waterSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    glasses: { type: Number, min: 0, max: 40, default: 0 },
  },
  { timestamps: true }
);
waterSchema.index({ user: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Water', waterSchema);
