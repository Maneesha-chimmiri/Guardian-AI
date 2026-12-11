const mongoose = require('mongoose');

const policeVerificationSchema = new mongoose.Schema(
  {
    officerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    policeId: { type: String, required: true, trim: true },
    name: { type: String, required: true },
    rank: { type: String, required: true },
    station: { type: String, required: true },
    officialEmail: { type: String, required: true, lowercase: true, trim: true },
    mobile: { type: String, required: true },
    aadhaar: { type: String },
    idCardImage: { type: String, required: true },
    selfieImage: { type: String, required: true },

    // Outcome of the automated govt-DB + face-match pipeline (utils/crimeMatcher.js-style
    // gate, run synchronously at registration time - see policeVerificationController.js).
    verificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
    },
    verificationScore: { type: Number }, // govt-DB field-match confidence, 0-100
    faceMatchScore: { type: Number }, // face cosine similarity, 0-100 (null if the face check couldn't run)

    // Separate human-in-the-loop gate - reachable regardless of the automated
    // outcome above; only this flag ever promotes User.role to 'police'.
    adminApproval: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    adminNote: { type: String },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },

    flagged: { type: Boolean, default: false },
    flagReasons: [{ type: String }],
  },
  { timestamps: true }
);

// Two APPROVED officers can never share a Police ID - enforced at the DB
// level as defense in depth. Pending/rejected resubmissions with a
// duplicate policeId are still allowed to exist (see utils/fraudDetection.js)
// so they can be flagged for admin review instead of silently failing.
policeVerificationSchema.index(
  { policeId: 1 },
  { unique: true, partialFilterExpression: { adminApproval: 'approved' } }
);

module.exports = mongoose.model('PoliceVerification', policeVerificationSchema);
