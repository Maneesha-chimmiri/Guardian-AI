const mongoose = require('mongoose');

// One per distinct client-side device fingerprint (see
// client/src/utils/deviceFingerprint.js). Tracks every account seen from
// that device so utils/deviceIntelligence.js can flag multi-accounting.
const deviceProfileSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, unique: true },
    userIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    ipAddresses: [{ type: String }],
    userAgent: { type: String },
    flagged: { type: Boolean, default: false },
    flagReasons: [{ type: String }], // 'multiple_accounts', 'repeated_fake_reports'
  },
  { timestamps: true }
);

module.exports = mongoose.model('DeviceProfile', deviceProfileSchema);
