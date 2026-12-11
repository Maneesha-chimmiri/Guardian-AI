const mongoose = require('mongoose');

const missingPersonReportSchema = new mongoose.Schema(
  {
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    age: { type: Number },
    photo: { type: String },
    description: { type: String },
    lastSeenLocation: {
      lat: { type: Number },
      lng: { type: Number },
    },
    lastSeenAt: { type: Date },
    status: {
      type: String,
      enum: ['active', 'found'],
      default: 'active',
    },
    foundAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MissingPersonReport', missingPersonReportSchema);
