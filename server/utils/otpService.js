// OTP gate for the crime-report flow when TrustProfile.restrictionLevel is
// 'otp_required' (Feature 6). Reuses the existing Twilio wrapper (utils/sms.js)
// - never used for SOS, which is never gated (see utils/trustEngine.js).
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Otp = require('../models/Otp');
const { sendSMS } = require('./sms');

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5; // mirrors authController.js's MAX_FAILED_LOGIN_ATTEMPTS
const OTP_LOCKOUT_MS = 15 * 60 * 1000; // mirrors authController.js's LOCKOUT_DURATION_MS

const generateAndSendOtp = async (user, purpose = 'crime_report') => {
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = await bcrypt.hash(code, 8);
  await Otp.create({ userId: user._id, codeHash, purpose, expiresAt: new Date(Date.now() + OTP_TTL_MS) });

  if (!user.phone) {
    return { sent: false, reason: 'no_phone_on_file' };
  }
  const result = await sendSMS(user.phone, `Your Guardian AI verification code is ${code}. It expires in 5 minutes.`);
  return { sent: result.ok, reason: result.ok ? undefined : result.error };
};

// Returns { valid, reason, lockedUntil? } instead of a plain boolean, so
// callers can distinguish "wrong code" from "too many attempts, locked out"
// (Module 7's OTP-abuse signal) - mirrors User's failedLoginAttempts/
// lockedUntil naming/semantics for consistency.
const verifyOtp = async (userId, code, purpose = 'crime_report') => {
  if (!code) return { valid: false, reason: 'missing_code' };

  const otp = await Otp.findOne({ userId, purpose, consumed: false, expiresAt: { $gte: new Date() } }).sort({
    createdAt: -1,
  });
  if (!otp) return { valid: false, reason: 'no_active_otp' };

  if (otp.lockedUntil && otp.lockedUntil > new Date()) {
    return { valid: false, reason: 'locked', lockedUntil: otp.lockedUntil };
  }

  const match = await bcrypt.compare(String(code), otp.codeHash);
  if (!match) {
    otp.attempts += 1;
    if (otp.attempts >= MAX_OTP_ATTEMPTS) {
      otp.lockedUntil = new Date(Date.now() + OTP_LOCKOUT_MS);
    }
    await otp.save();
    return { valid: false, reason: otp.lockedUntil ? 'locked' : 'incorrect_code', lockedUntil: otp.lockedUntil };
  }

  otp.consumed = true;
  otp.consumedAt = new Date();
  await otp.save();
  return { valid: true };
};

module.exports = { generateAndSendOtp, verifyOtp };
