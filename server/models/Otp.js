const mongoose = require('mongoose');

// Short-lived SMS codes gating crime-report submission once a citizen's
// TrustProfile.restrictionLevel is 'otp_required'. Never used for SOS - see
// utils/trustEngine.js for why SOS is never gated.
const otpSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    codeHash: { type: String, required: true },
    purpose: { type: String, default: 'crime_report' },
    expiresAt: { type: Date, required: true },
    consumed: { type: Boolean, default: false },
    consumedAt: { type: Date },
    attempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Otp', otpSchema);
