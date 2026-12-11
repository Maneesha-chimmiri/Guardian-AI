// Lightweight, log-based Module-7 threat-detection aggregation. Kept as its
// own controller (not folded into safetyIntelController.js), mirroring how
// trustController.js stays separate from crimeController.js despite
// overlapping domains - this is account/credential-security aggregation, a
// distinct concern from geospatial area-risk scoring.
const User = require('../models/User');
const Otp = require('../models/Otp');
const LoginEvent = require('../models/LoginEvent');
const DeviceProfile = require('../models/DeviceProfile');
const catchAsync = require('../utils/catchAsync');

const CRED_STUFFING_WINDOW_MS = 10 * 60 * 1000;
const CRED_STUFFING_MIN_ATTEMPTS = 10;
const CRED_STUFFING_MIN_ACCOUNTS = 3;
const NEW_DEVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

const getLockedAccounts = () =>
  User.find({ lockedUntil: { $gt: new Date() } }, 'name email lockedUntil failedLoginAttempts');

// Credential-stuffing signal: an IP failing logins against many DIFFERENT
// accounts in a short window - distinct from per-account lockout, which only
// catches repeated guesses against ONE account.
const getFlaggedIps = async () => {
  const since = new Date(Date.now() - CRED_STUFFING_WINDOW_MS);
  return LoginEvent.aggregate([
    { $match: { success: false, createdAt: { $gte: since }, ip: { $ne: null } } },
    {
      $group: {
        _id: '$ip',
        failedAttempts: { $sum: 1 },
        distinctAccounts: { $addToSet: '$email' },
        lastAttemptAt: { $max: '$createdAt' },
      },
    },
    {
      $project: {
        _id: 0,
        ip: '$_id',
        failedAttempts: 1,
        lastAttemptAt: 1,
        distinctAccountsTargeted: { $size: '$distinctAccounts' },
      },
    },
    { $match: { failedAttempts: { $gte: CRED_STUFFING_MIN_ATTEMPTS }, distinctAccountsTargeted: { $gte: CRED_STUFFING_MIN_ACCOUNTS } } },
    { $sort: { failedAttempts: -1 } },
  ]);
};

const getOtpAbuse = () => Otp.find({ lockedUntil: { $gt: new Date() } }).populate('userId', 'name email');

const getNewDeviceLogins = () => {
  const since = new Date(Date.now() - NEW_DEVICE_WINDOW_MS);
  return LoginEvent.find({ success: true, newDeviceForAccount: true, createdAt: { $gte: since } })
    .populate('userId', 'name email')
    .sort({ createdAt: -1 })
    .limit(50);
};

// GET /api/safety-intel/cyber-summary (police/admin only)
const getCyberSummary = catchAsync(async (req, res) => {
  const [lockedAccounts, flaggedIps, otpAbuse, newDeviceLogins, disposableEmailCount, torFlaggedDeviceCount] =
    await Promise.all([
      getLockedAccounts(),
      getFlaggedIps(),
      getOtpAbuse(),
      getNewDeviceLogins(),
      User.countDocuments({ isDisposableEmail: true }),
      DeviceProfile.countDocuments({ flagReasons: 'possible_tor_exit_node' }),
    ]);

  res.status(200).json({
    generatedAt: new Date(),
    lockedAccounts: {
      count: lockedAccounts.length,
      accounts: lockedAccounts.map((u) => ({
        userId: u._id,
        name: u.name,
        email: u.email,
        lockedUntil: u.lockedUntil,
        failedLoginAttempts: u.failedLoginAttempts,
      })),
    },
    flaggedIps: { count: flaggedIps.length, ips: flaggedIps },
    otpAbuse: {
      count: otpAbuse.length,
      entries: otpAbuse.map((o) => ({
        userId: o.userId?._id,
        name: o.userId?.name,
        purpose: o.purpose,
        attempts: o.attempts,
        lockedUntil: o.lockedUntil,
      })),
    },
    newDeviceLogins: {
      count: newDeviceLogins.length,
      entries: newDeviceLogins.map((e) => ({
        userId: e.userId?._id,
        name: e.userId?.name,
        email: e.email,
        deviceId: e.deviceId,
        ip: e.ip,
        loginAt: e.createdAt,
      })),
    },
    // Best-effort heuristics, not real VPN detection - see
    // utils/disposableEmailDomains.js and utils/torExitList.js.
    torOrDisposableFlags: {
      disposableEmailAccounts: disposableEmailCount,
      torFlaggedDevices: torFlaggedDeviceCount,
    },
  });
});

module.exports = { getCyberSummary };
