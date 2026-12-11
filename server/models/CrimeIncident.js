const mongoose = require('mongoose');

const crimeIncidentSchema = new mongoose.Schema(
  {
    crimeType: {
      type: String,
      enum: ['theft', 'robbery', 'assault', 'harassment', 'missing_person', 'sos_emergency', 'other'],
      required: true,
    },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical'],
      default: 'medium',
    },
    riskScore: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'verified', 'resolved', 'false_report'],
      default: 'pending',
    },
    reportCount: { type: Number, default: 1 },
    spamCount: { type: Number, default: 0 },
    representativeDescription: { type: String },
    firstReportedAt: { type: Date, default: Date.now },
    lastReportedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// Backs the candidate pre-filter query in utils/crimeMatcher.js (same crime
// type + a lat/lng bounding box) - a plain compound index, not 2dsphere, to
// match this codebase's flat-lat/lng convention (see SOSAlert/MissingPersonReport).
crimeIncidentSchema.index({ crimeType: 1, lat: 1, lng: 1 });

module.exports = mongoose.model('CrimeIncident', crimeIncidentSchema);
