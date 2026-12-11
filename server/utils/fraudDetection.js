// Step 8 - lightweight, rule-based fraud signals for police registrations.
// Honest scope note: detecting a forged/fake ID card image via computer
// vision is NOT attempted here (not a realistically buildable feature in
// this project) - "fake ID" fraud detection is limited to flagging
// duplicate identifiers, not image forensics.
const PoliceVerification = require('../models/PoliceVerification');

// Checks a new registration's identifiers against every prior submission.
// Registration now happens at signup time (no existing account to exclude -
// every call is for a brand-new applicant), so unlike an "edit my profile"
// style dedup check, there's no officerId to carve out here.
//
// An APPROVED account already holding one of these exact identifiers is a
// hard block (mirrors the DB-level partial unique index on
// PoliceVerification.policeId, just with a friendlier error message before
// hitting a raw duplicate-key error). Everything else is flagged for admin
// review rather than blocked outright, since collisions can be legitimate
// (e.g. a typo'd resubmission) as well as fraudulent.
const checkForFraud = async ({ policeId, mobile, officialEmail, aadhaar }) => {
  const approvedDuplicate = await PoliceVerification.findOne({
    adminApproval: 'approved',
    $or: [{ policeId }, { mobile }, { officialEmail }, ...(aadhaar ? [{ aadhaar }] : [])],
  });
  if (approvedDuplicate) {
    return {
      blocked: true,
      blockReason: 'An approved officer account already uses one of these identifiers.',
      flagged: false,
      flagReasons: [],
    };
  }

  const [dupId, dupMobile, dupEmail, dupAadhaar] = await Promise.all([
    PoliceVerification.exists({ policeId }),
    PoliceVerification.exists({ mobile }),
    PoliceVerification.exists({ officialEmail }),
    aadhaar ? PoliceVerification.exists({ aadhaar }) : Promise.resolve(false),
  ]);

  const flagReasons = [];
  if (dupId) flagReasons.push('duplicate_police_id');
  if (dupMobile) flagReasons.push('duplicate_mobile');
  if (dupEmail) flagReasons.push('duplicate_official_email');
  if (dupAadhaar) flagReasons.push('duplicate_aadhaar');

  return { blocked: false, blockReason: null, flagged: flagReasons.length > 0, flagReasons };
};

module.exports = { checkForFraud };
