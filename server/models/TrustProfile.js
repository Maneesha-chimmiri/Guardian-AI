const mongoose = require('mongoose');

// One per citizen. Tracks reporting behavior over time so the AI Decision
// Engine (utils/trustEngine.js) can weigh a new report against this user's
// history instead of judging it in isolation.
const trustProfileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    trustScore: { type: Number, default: 100 }, // clamped [0,100] by utils/trustEngine.js#applyTrustDelta
    totalReports: { type: Number, default: 0 },
    verifiedReports: { type: Number, default: 0 },
    falseReports: { type: Number, default: 0 },
    cancelledReports: { type: Number, default: 0 },
    spamReports: { type: Number, default: 0 },
    sosTriggerCount: { type: Number, default: 0 },
    averageResponseAccuracy: { type: Number, default: 100 }, // % of police-reviewed reports marked genuine
    restrictionLevel: {
      type: String,
      enum: ['none', 'otp_required', 'rate_limited', 'review_mode'],
      default: 'none',
    },
    lastReportAt: { type: Date },
    lastReportLocation: {
      lat: { type: Number },
      lng: { type: Number },
    },
    lastReportBoundaryId: { type: mongoose.Schema.Types.ObjectId, ref: 'PoliceBoundary', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TrustProfile', trustProfileSchema);
