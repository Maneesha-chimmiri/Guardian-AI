const mongoose = require('mongoose');

// One document per citizen-submitted criminal intelligence / suspicious
// activity tip, tracked through its own individual investigation lifecycle.
// Deliberately NOT merged like CrimeIncident/IncidentReport (utils/crimeMatcher.js) -
// every submission here keeps its own Case ID, one assigned officer, and one
// auditable timeline.
const intelligenceCaseSchema = new mongoose.Schema(
  {
    caseId: { type: String, unique: true },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isAnonymous: { type: Boolean, default: false },

    incidentType: {
      type: String,
      enum: [
        'suspicious_person',
        'drug_activity',
        'human_trafficking',
        'illegal_weapons',
        'theft',
        'robbery',
        'assault',
        'missing_person_info',
        'illegal_activities',
        'terrorism_related',
        'other',
      ],
      required: true,
    },
    title: { type: String, required: true },
    description: { type: String, required: true },
    lat: { type: Number },
    lng: { type: Number },
    occurredAt: { type: Date },
    photos: [{ type: String }],
    videos: [{ type: String }],
    audio: [{ type: String }],

    priority: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    status: {
      type: String,
      enum: ['new', 'under_review', 'citizen_verified', 'investigation_started', 'action_taken', 'resolved', 'rejected'],
      default: 'new',
    },
    assignedOfficer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    assignedAt: { type: Date },

    verification: {
      callStatus: { type: String, enum: ['not_called', 'completed', 'no_answer', 'unable_to_contact'], default: 'not_called' },
      callDurationSeconds: { type: Number },
      result: { type: String, enum: ['confirmed', 'false_information', 'unable_to_contact', 'needs_further_investigation'] },
      notes: { type: String },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      verifiedAt: { type: Date },
    },

    resolution: {
      summary: { type: String },
      actionTaken: { type: String },
      suspectArrested: { type: Boolean },
      evidenceCollected: { type: Boolean },
      firRegistered: { type: Boolean },
      citizenSafe: { type: Boolean },
      additionalNotes: { type: String },
      photos: [{ type: String }],
      documents: [{ type: String }],
      firDocument: { type: String },
      officerSignature: { type: String },
      resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      resolvedAt: { type: Date },
    },

    rejection: {
      reason: { type: String },
      rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      rejectedAt: { type: Date },
    },

    feedback: {
      satisfactionRating: { type: Number, min: 1, max: 5 },
      responseSpeedRating: { type: Number, min: 1, max: 5 },
      issueResolved: { type: String, enum: ['yes', 'partially', 'no'] },
      officerBehaviorRating: { type: Number, min: 1, max: 5 },
      wouldReportAgain: { type: Boolean },
      comments: { type: String },
      submittedAt: { type: Date },
    },

    timeline: [
      {
        status: { type: String },
        at: { type: Date, default: Date.now },
        officer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        notes: { type: String },
      },
    ],

    // Populated from utils/trustEngine.js#assessReport (sourceType:'intelligence_case') -
    // reuses the Spam & Fake Incident Detection System instead of scoring from scratch.
    aiConfidence: { type: Number },
    trustScoreAtSubmission: { type: Number },
  },
  { timestamps: true }
);

module.exports = mongoose.model('IntelligenceCase', intelligenceCaseSchema);
