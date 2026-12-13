const mongoose = require('mongoose');

const sosAlertSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    // 'current' = fresh GPS fix at trigger time; 'last_known' = cached fallback
    // used when GPS was denied/unavailable.
    locationSource: { type: String, enum: ['current', 'last_known'], default: 'current' },
    locationCapturedAt: { type: Date },
    message: { type: String, default: 'Emergency SOS triggered' },
    status: {
      type: String,
      enum: ['active', 'resolved', 'cancelled'],
      default: 'active',
    },
    resolvedAt: { type: Date },
    cancelledAt: { type: Date },
    boundaryId: { type: mongoose.Schema.Types.ObjectId, ref: 'PoliceBoundary', default: null },
    withinJurisdiction: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SOSAlert', sosAlertSchema);
