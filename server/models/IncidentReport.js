const mongoose = require('mongoose');

const incidentReportSchema = new mongoose.Schema(
  {
    // Not required: a spam submission with no nearby incident to attach to
    // (crimeMatcher.js#findOrCreateIncident) is stored unlinked rather than
    // spawning a throwaway CrimeIncident just to hold it.
    incident: { type: mongoose.Schema.Types.ObjectId, ref: 'CrimeIncident' },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    description: { type: String },
    photos: [{ type: String }],
    videos: [{ type: String }],
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
    similarityScore: { type: Number },
    distanceFromIncident: { type: Number },
    isSpam: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('IncidentReport', incidentReportSchema);
