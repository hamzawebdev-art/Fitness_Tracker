const mongoose = require('mongoose');

// One invitation = one user ID + that user's registered e-mail. The link token and the OTP only work for this record.
const inviteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    email: { type: String, required: true }, // the user's registered e-mail when the invitation was created
    tokenHash: { type: String, required: true, unique: true }, // sha256 of the link token (the token itself is never stored)
    status: { type: String, enum: ['sent', 'verified', 'confirmed', 'rejected', 'cancelled'], default: 'sent', index: true },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    otpHash: { type: String, default: '' },
    otpExpires: { type: Date },
    otpSentAt: { type: Date },
    otpSendCount: { type: Number, default: 0 },
    otpAttempts: { type: Number, default: 0 },
    verifiedAt: { type: Date },
    confirmedAt: { type: Date },
    permissions: { type: [String], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AdminInvite', inviteSchema);
