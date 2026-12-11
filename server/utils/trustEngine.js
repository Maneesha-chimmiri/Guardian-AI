// AI Decision Engine for the Spam & Fake Incident Detection System.
// Rules 1-8 detect specific suspicious patterns; the scorers blend them (plus
// evidence/location/history) into a spam confidence and a final authenticity
// score; applyTrustDelta is the only place TrustProfile.trustScore changes.
//
// Honest scope notes (documented, not silently overstated):
//  - Classification thresholds below are reasonable starting defaults, NOT
//    calibrated against any real labeled dataset - there isn't one yet.
//  - VPN detection (Feature 7) is NOT implemented - it needs a paid IP
//    intelligence API. deviceIntelligence.js only detects device/account
//    reuse, which is real signal on its own.
const TrustProfile = require('../models/TrustProfile');
const ReportAssessment = require('../models/ReportAssessment');
const IncidentReport = require('../models/IncidentReport');
const IntelligenceCase = require('../models/IntelligenceCase');
const SOSAlert = require('../models/SOSAlert');
const { distanceMeters } = require('./geo');
const { checkSimilarity, isLikelySpam } = require('./crimeMatcher');

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// ---------------------------------------------------------------------------
// Feature 1 - point deltas, applied via applyTrustDelta only.
// ---------------------------------------------------------------------------
const TRUST_DELTAS = {
  verified: 2,
  helpful_evidence: 3,
  police_confirmed_genuine: 5,
  false_report: -20,
  spam_report: -30,
  multiple_fake: -50,
};

// Feature 6 thresholds.
const restrictionLevelForScore = (score) => {
  if (score < 10) return 'review_mode';
  if (score < 20) return 'rate_limited';
  if (score < 40) return 'otp_required';
  return 'none';
};

const applyTrustDelta = async (trustProfile, eventType) => {
  const delta = TRUST_DELTAS[eventType] ?? 0;
  trustProfile.trustScore = clamp(trustProfile.trustScore + delta, 0, 100);
  trustProfile.restrictionLevel = restrictionLevelForScore(trustProfile.trustScore);
  await trustProfile.save();
  return trustProfile;
};

// ---------------------------------------------------------------------------
// Rules 1-8. Each returns { triggered, flag, weight } - weight only matters
// when triggered.
// ---------------------------------------------------------------------------
const RULE_WEIGHTS = {
  velocity: 25,
  velocity_tight: 35, // Rule 6: seconds apart is a stronger signal than Rule 1's 10-minute window
  duplicate_location: 15,
  duplicate_description: 20,
  gibberish_text: 20,
  rapid_cancel: 20,
  impossible_movement: 35,
  jurisdiction_hopping: 20, // Rule 9: a complementary identity-based signal, softer than raw impossible speed
  prior_fake_history: 10, // per prior false/spam report, capped in computeSpamConfidence
};

// Rule 1 + Rule 6
const detectVelocity = (reportsInLast10Min, secondsSinceLastReport) => {
  if (secondsSinceLastReport != null && secondsSinceLastReport < 15) {
    return { triggered: true, flag: 'velocity', weight: RULE_WEIGHTS.velocity_tight };
  }
  if (reportsInLast10Min >= 5) {
    return { triggered: true, flag: 'velocity', weight: RULE_WEIGHTS.velocity };
  }
  return { triggered: false };
};

// Rule 2
const detectDuplicateLocation = (repeatedLocationCount) => {
  if (repeatedLocationCount >= 3) {
    return { triggered: true, flag: 'duplicate_location', weight: RULE_WEIGHTS.duplicate_location };
  }
  return { triggered: false };
};

// Rule 3 - async, calls the ML similarity service (fails safe to "no match",
// same convention as crimeMatcher.js).
const detectDuplicateDescription = async (description, priorDescriptions) => {
  if (!description || !priorDescriptions.length) return { triggered: false };
  const { bestScore } = await checkSimilarity(description, priorDescriptions);
  if (bestScore >= 0.6) {
    return { triggered: true, flag: 'duplicate_description', weight: RULE_WEIGHTS.duplicate_description };
  }
  return { triggered: false };
};

// Rule 4 - broader than crimeMatcher.js#isLikelySpam: also catches short
// repeated-substring spam like "helphelphelp" and a common-junk blocklist.
const GIBBERISH_BLOCKLIST = new Set(['test', 'testing', '123', '1234', 'asdf', 'xyz', 'abc', 'none', 'na', 'n/a']);

const isRepeatedSubstring = (text) => {
  if (text.length < 4) return false;
  for (let chunkLen = 1; chunkLen <= Math.floor(text.length / 2); chunkLen += 1) {
    const chunk = text.slice(0, chunkLen);
    const repeated = chunk.repeat(Math.ceil(text.length / chunkLen)).slice(0, text.length);
    if (repeated === text) return true;
  }
  return false;
};

const detectGibberishText = (description) => {
  if (isLikelySpam(description)) {
    return { triggered: true, flag: 'gibberish_text', weight: RULE_WEIGHTS.gibberish_text };
  }
  const trimmed = (description || '').trim().toLowerCase();
  if (GIBBERISH_BLOCKLIST.has(trimmed) || isRepeatedSubstring(trimmed.replace(/\s+/g, ''))) {
    return { triggered: true, flag: 'gibberish_text', weight: RULE_WEIGHTS.gibberish_text };
  }
  return { triggered: false };
};

// Rule 5
const detectRapidCancel = (cancelCountLast30Min) => {
  if (cancelCountLast30Min >= 3) {
    return { triggered: true, flag: 'rapid_cancel', weight: RULE_WEIGHTS.rapid_cancel };
  }
  return { triggered: false };
};

// Rule 7 - implied speed between this report and the user's last one.
// >900 km/h is faster than a commercial flight cruises, i.e. physically
// impossible for two reports minutes apart from the same person.
const IMPOSSIBLE_SPEED_KMH = 900;

const detectImpossibleMovement = (lastLocation, lastReportAt, lat, lng, now) => {
  if (!lastLocation || lastLocation.lat == null || !lastReportAt) return { triggered: false };
  const hours = (now - new Date(lastReportAt).getTime()) / (1000 * 60 * 60);
  if (hours <= 0) return { triggered: false };
  const km = distanceMeters(lastLocation.lat, lastLocation.lng, lat, lng) / 1000;
  const speedKmh = km / hours;
  if (speedKmh > IMPOSSIBLE_SPEED_KMH) {
    return { triggered: true, flag: 'impossible_movement', weight: RULE_WEIGHTS.impossible_movement, speedKmh };
  }
  return { triggered: false };
};

// Rule 9 - "jurisdiction hopping": same citizen's SOS reports landing in
// different police jurisdictions within a short window. Complements Rule 7
// (pure speed) with an identity-based signal - a hop that doesn't clear the
// impossible-speed threshold can still be worth flagging on its own. Only
// ever triggers for sourceType 'sos': boundaryId is undefined for
// crime_report/intelligence_case (jurisdiction tagging is SOSAlert-only
// scope, see models/SOSAlert.js#boundaryId), and an undefined boundaryId
// short-circuits this rule entirely - no sourceType special-casing needed.
const JURISDICTION_HOP_WINDOW_MINUTES = 30;

const detectJurisdictionHopping = (lastReportBoundaryId, lastReportAt, boundaryId, now) => {
  if (!lastReportBoundaryId || !boundaryId || !lastReportAt) return { triggered: false };
  if (lastReportBoundaryId.toString() === boundaryId.toString()) return { triggered: false };
  const minutes = (now - new Date(lastReportAt).getTime()) / (1000 * 60);
  if (minutes >= 0 && minutes <= JURISDICTION_HOP_WINDOW_MINUTES) {
    return { triggered: true, flag: 'jurisdiction_hopping', weight: RULE_WEIGHTS.jurisdiction_hopping };
  }
  return { triggered: false };
};

// Rule 8
const detectPriorFakeHistory = (falseReports, spamReports) => {
  const priorCount = (falseReports || 0) + (spamReports || 0);
  if (priorCount > 0) {
    return {
      triggered: true,
      flag: 'prior_fake_history',
      weight: Math.min(40, priorCount * RULE_WEIGHTS.prior_fake_history),
    };
  }
  return { triggered: false };
};

// ---------------------------------------------------------------------------
// Feature 3 - blend triggered rule weights into a single 0-100 spam confidence.
// ---------------------------------------------------------------------------
const computeSpamConfidence = (triggeredRules) => {
  const total = triggeredRules.reduce((sum, r) => sum + r.weight, 0);
  return clamp(Math.round(total), 0, 100);
};

// Starting-point thresholds - see file header. Tune once real reviewed data exists.
const classify = (spamConfidence) => {
  if (spamConfidence >= 70) return 'confirmed_fake';
  if (spamConfidence >= 40) return 'possible_spam';
  if (spamConfidence >= 15) return 'suspicious';
  return 'genuine';
};

// Feature 8
const computeEvidenceScore = ({ hasPhoto, hasVideo, hasAudio, hasLiveGPS, isDuplicateEvidence }) => {
  let score = 30;
  if (hasPhoto) score += 20;
  if (hasVideo) score += 20;
  if (hasAudio) score += 15;
  if (hasLiveGPS) score += 15;
  if (!hasPhoto && !hasVideo && !hasAudio && !hasLiveGPS) score -= 10;
  if (isDuplicateEvidence) score -= 40;
  return clamp(score, 0, 100);
};

// Feeds Feature 10 - how plausible this report's location is given the
// user's last known one. No prior location to compare against is not itself
// suspicious (new users get the benefit of the doubt).
const computeLocationConsistencyScore = (movementFlag) => {
  if (!movementFlag.triggered) return 100;
  if (movementFlag.speedKmh > IMPOSSIBLE_SPEED_KMH) return 10;
  return 60;
};

// Feeds Feature 10 - "how clean is this user's history", distinct from their
// overall trustScore (which also rewards good behavior, not just penalizes bad).
const computeHistoryScore = (trustProfile) => {
  const penalty = (trustProfile.falseReports || 0) * 10 + (trustProfile.spamReports || 0) * 15;
  return clamp(100 - penalty, 0, 100);
};

// Feature 10 - worked example in the spec (90/85/95/100 -> 92%) is exactly
// reproduced by these weights.
const computeAuthenticityScore = ({ trustScore, evidenceScore, locationConsistencyScore, historyScore }) =>
  clamp(Math.round(trustScore * 0.3 + evidenceScore * 0.25 + locationConsistencyScore * 0.25 + historyScore * 0.2), 0, 100);

// ---------------------------------------------------------------------------
// Orchestration - the only functions here that touch the database.
// ---------------------------------------------------------------------------

const getOrCreateTrustProfile = async (userId) => {
  let profile = await TrustProfile.findOne({ userId });
  if (!profile) {
    profile = await TrustProfile.create({ userId });
  }
  return profile;
};

// Called right after a SOSAlert or IncidentReport is created. Never blocks or
// rejects the report itself - callers decide separately (crimeController.js)
// whether restrictionLevel should gate the *next* submission.
const assessReport = async ({
  reporterId,
  sourceType, // 'sos' | 'crime_report'
  sourceId,
  lat,
  lng,
  description,
  deviceId,
  ipAddress,
  boundaryId, // undefined for crime_report/intelligence_case; null/ObjectId for sos
  evidence = {},
}) => {
  const now = new Date();
  const trustProfile = await getOrCreateTrustProfile(reporterId);

  const tenMinAgo = new Date(now.getTime() - 10 * 60 * 1000);
  const reportsInLast10Min = await ReportAssessment.countDocuments({ reporterId, createdAt: { $gte: tenMinAgo } });
  const secondsSinceLastReport = trustProfile.lastReportAt
    ? (now.getTime() - new Date(trustProfile.lastReportAt).getTime()) / 1000
    : null;

  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const repeatedLocationCount =
    lat != null && lng != null
      ? await ReportAssessment.countDocuments({
          reporterId,
          createdAt: { $gte: dayAgo },
          lat: { $gte: lat - 0.0005, $lte: lat + 0.0005 },
          lng: { $gte: lng - 0.0005, $lte: lng + 0.0005 },
        })
      : 0;

  let priorDescriptions = [];
  if (sourceType === 'crime_report' && description) {
    const priorReports = await IncidentReport.find({ reportedBy: reporterId })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('description');
    priorDescriptions = priorReports.map((r) => r.description).filter(Boolean);
  } else if (sourceType === 'intelligence_case' && description) {
    const priorCases = await IntelligenceCase.find({ reportedBy: reporterId })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('description');
    priorDescriptions = priorCases.map((c) => c.description).filter(Boolean);
  }

  const movementFlag = detectImpossibleMovement(trustProfile.lastReportLocation, trustProfile.lastReportAt, lat, lng, now.getTime());
  const jurisdictionHopFlag = detectJurisdictionHopping(
    trustProfile.lastReportBoundaryId,
    trustProfile.lastReportAt,
    boundaryId,
    now.getTime()
  );

  // Rules 3 & 4 judge free-text report content - only meaningful for
  // crime-report/intelligence-case descriptions the citizen actually typed.
  // SOS's `message` is boilerplate ("Emergency SOS triggered") on a one-tap
  // panic button, so judging it for "gibberish" would flag every normal SOS press.
  const textRules =
    sourceType === 'crime_report' || sourceType === 'intelligence_case'
      ? [await detectDuplicateDescription(description, priorDescriptions), detectGibberishText(description)]
      : [];

  const rules = [
    detectVelocity(reportsInLast10Min, secondsSinceLastReport),
    detectDuplicateLocation(repeatedLocationCount),
    ...textRules,
    movementFlag,
    jurisdictionHopFlag,
    detectPriorFakeHistory(trustProfile.falseReports, trustProfile.spamReports),
  ].filter((r) => r.triggered);

  const spamConfidence = computeSpamConfidence(rules);
  const classification = classify(spamConfidence);

  const evidenceScore = computeEvidenceScore(evidence);
  const locationConsistencyScore = computeLocationConsistencyScore(movementFlag);
  const historyScore = computeHistoryScore(trustProfile);
  const authenticityScore = computeAuthenticityScore({
    trustScore: trustProfile.trustScore,
    evidenceScore,
    locationConsistencyScore,
    historyScore,
  });

  const assessment = await ReportAssessment.create({
    reporterId,
    sourceType,
    sourceId,
    lat,
    lng,
    timestamp: now,
    deviceId,
    ipAddress,
    trustScoreAtSubmission: trustProfile.trustScore,
    evidenceScore,
    locationConsistencyScore,
    historyScore,
    spamConfidence,
    authenticityScore,
    classification,
    spamFlags: rules.map((r) => r.flag),
    features: {
      reportFrequency: reportsInLast10Min + 1,
      gpsDistanceFromLast:
        trustProfile.lastReportLocation?.lat != null && lat != null
          ? Math.round(distanceMeters(trustProfile.lastReportLocation.lat, trustProfile.lastReportLocation.lng, lat, lng))
          : null,
      minutesSinceLastReport: secondsSinceLastReport != null ? Math.round(secondsSinceLastReport / 60) : null,
      fakeHistoryCount: (trustProfile.falseReports || 0) + (trustProfile.spamReports || 0),
    },
  });

  trustProfile.totalReports += 1;
  if (sourceType === 'sos') trustProfile.sosTriggerCount += 1;
  trustProfile.lastReportAt = now;
  if (lat != null && lng != null) trustProfile.lastReportLocation = { lat, lng };
  // undefined (crime_report/intelligence_case) leaves the field untouched;
  // null or an ObjectId (sos, in or out of jurisdiction) always overwrites it.
  if (boundaryId !== undefined) trustProfile.lastReportBoundaryId = boundaryId;
  await trustProfile.save();

  return { assessment, trustProfile };
};

// Called from sosController.js#cancelAlert (Rule 5). Does not create a new
// ReportAssessment - it enriches the existing one for this alert so a
// rapid-cancel pattern surfaces on the dashboard without inventing a
// duplicate "report" row for what is really the same incident being retracted.
const recordCancellation = async ({ reporterId, sosAlertId }) => {
  const trustProfile = await getOrCreateTrustProfile(reporterId);
  trustProfile.cancelledReports += 1;
  await trustProfile.save();

  const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);
  const cancelCountLast30Min = await SOSAlert.countDocuments({
    user: reporterId,
    status: 'cancelled',
    cancelledAt: { $gte: thirtyMinAgo },
  });

  const rapidCancel = detectRapidCancel(cancelCountLast30Min);
  if (rapidCancel.triggered) {
    const assessment = await ReportAssessment.findOne({ sourceType: 'sos', sourceId: sosAlertId });
    if (assessment && !assessment.spamFlags.includes('rapid_cancel')) {
      assessment.spamFlags.push('rapid_cancel');
      assessment.spamConfidence = clamp(assessment.spamConfidence + rapidCancel.weight, 0, 100);
      assessment.classification = classify(assessment.spamConfidence);
      await assessment.save();
    }
  }

  return trustProfile;
};

module.exports = {
  TRUST_DELTAS,
  restrictionLevelForScore,
  applyTrustDelta,
  getOrCreateTrustProfile,
  assessReport,
  recordCancellation,
  computeSpamConfidence,
  classify,
  computeAuthenticityScore,
};
