const mongoose = require('mongoose');

// One doc per login ATTEMPT (success or failure) at POST /api/auth/login.
// Backs two Module-7 signals that need a time-ordered, cross-request history
// User.failedLoginAttempts/DeviceProfile alone can't provide on their own:
//   - per-IP credential-stuffing detection across DIFFERENT accounts
//   - "new device at login" account-takeover surfacing
// Mongo-backed (not in-memory) deliberately - an in-memory map would reset on
// every server restart, silently losing an active attack's history, and
// would be wrong/incomplete if this ever runs as more than one Node process.
// Every other cross-cutting security signal in this app (TrustProfile,
// DeviceProfile) is already Mongo-backed for the same reason. A TTL index
// keeps this bounded so it never grows unbounded.
const loginEventSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // absent if email matched no account
  ip: { type: String },
  success: { type: Boolean, required: true },
  deviceId: { type: String },
  newDeviceForAccount: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 }, // auto-purge after 30 days
});

loginEventSchema.index({ ip: 1, createdAt: -1 });
loginEventSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('LoginEvent', loginEventSchema);
