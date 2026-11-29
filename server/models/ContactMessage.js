const mongoose = require('mongoose');

// Messages sent from the public "Contact support" form (works without login, e.g. for blocked accounts)
const contactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    username: { type: String, trim: true, lowercase: true, maxlength: 30, default: '' },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 100, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
    reason: { type: String, enum: ['blocked', 'account', 'other'], default: 'blocked' },
    message: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
    status: { type: String, enum: ['new', 'resolved'], default: 'new', index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ContactMessage', contactSchema);
