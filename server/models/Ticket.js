const mongoose = require('mongoose');

const replySchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['user', 'admin'], required: true },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

const ticketSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subject: { type: String, required: true, trim: true, minlength: 3, maxlength: 100 },
    category: { type: String, enum: ['bug', 'question', 'account', 'feedback', 'other'], default: 'question' },
    message: { type: String, required: true, trim: true, minlength: 5, maxlength: 2000 },
    rating: { type: Number, min: 1, max: 5 }, // only for feedback
    status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open', index: true },
    replies: [replySchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Ticket', ticketSchema);
