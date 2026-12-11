const mongoose = require('mongoose');

// One row per submitted report (SOS or crime report) - the AI Decision
// Engine's output for that specific submission. Deliberately decoupled from
// SOSAlert/IncidentReport (sourceType + sourceId instead of a typed ref) so
// neither of those models needed to change.
const reportAssessmentSchema = new mongoose.Schema(
  {
    reporterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sourceType: { type: String, enum: ['sos', 'crime_report', 'intelligence_case'], required: true },
    sourceId: { type: mongoose.Schema.Types.ObjectId, required: true },

    lat: { type: Number },
    lng: { type: Number },
    timestamp: { type: Date, default: Date.now },
    deviceId: { type: String },
    ipAddress: { type: String },

    // AI Decision Engine components (0-100 each) - see utils/trustEngine.js
    trustScoreAtSubmission: { type: Number },
    evidenceScore: { type: Number },
    locationConsistencyScore: { type: Number },
    historyScore: { type: Number },
    spamConfidence: { type: Number },
    authenticityScore: { type: Number },

    classification: {
      type: String,
      enum: ['genuine', 'suspicious', 'possible_spam', 'confirmed_fake'],
      default: 'genuine',
    },
    spamFlags: [{ type: String }],

    policeDecision: {
      type: String,
      enum: ['pending', 'genuine', 'fake', 'needs_investigation', 'accidental_trigger'],
      default: 'pending',
    },
    policeNote: { type: String },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },

    // ML-ready feature snapshot - raw inputs alongside the computed scores
    // above, so a future classifier can be trained directly off this collection.
    features: {
      reportFrequency: { type: Number },
      gpsDistanceFromLast: { type: Number },
      minutesSinceLastReport: { type: Number },
      fakeHistoryCount: { type: Number },
    },
  },
  { timestamps: true }
);

reportAssessmentSchema.index({ reporterId: 1, createdAt: -1 });

module.exports = mongoose.model('ReportAssessment', reportAssessmentSchema);
