const TrustProfile = require('../models/TrustProfile');
const ReportAssessment = require('../models/ReportAssessment');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { applyTrustDelta, classify } = require('../utils/trustEngine');
const { generateAndSendOtp } = require('../utils/otpService');

// Feature 3's badge vocabulary, reused everywhere a classification needs a
// human label - deliberately NOT calling anything "Blocked", since this
// system never permanently blocks an account (see trustEngine.js header).
const CLASSIFICATION_LABELS = {
  genuine: { label: 'Genuine', badge: '🟢' },
  suspicious: { label: 'Suspicious', badge: '🟡' },
  possible_spam: { label: 'Possible Spam', badge: '🟠' },
  confirmed_fake: { label: 'Fake', badge: '🔴' },
};

const toProfilePayload = (profile, user, latestAssessment) => ({
  // profile.userId is sometimes a populated user doc (getProfiles) and
  // sometimes a plain ObjectId (getProfileDetail, which fetches `user`
  // separately) - always emit the plain id here, never the populated object.
  userId: profile.userId?._id || profile.userId,
  name: user?.name,
  email: user?.email,
  trustScore: profile.trustScore,
  totalReports: profile.totalReports,
  verifiedReports: profile.verifiedReports,
  falseReports: profile.falseReports,
  cancelledReports: profile.cancelledReports,
  spamReports: profile.spamReports,
  sosTriggerCount: profile.sosTriggerCount,
  averageResponseAccuracy: profile.averageResponseAccuracy,
  restrictionLevel: profile.restrictionLevel,
  latestSpamConfidence: latestAssessment?.spamConfidence ?? 0,
  classification: latestAssessment?.classification ?? 'genuine',
  ...CLASSIFICATION_LABELS[latestAssessment?.classification ?? 'genuine'],
});

const toAssessmentPayload = (assessment) => ({
  _id: assessment._id,
  reporterId: assessment.reporterId?._id || assessment.reporterId,
  reporterName: assessment.reporterId?.name,
  sourceType: assessment.sourceType,
  sourceId: assessment.sourceId,
  lat: assessment.lat,
  lng: assessment.lng,
  trustScoreAtSubmission: assessment.trustScoreAtSubmission,
  evidenceScore: assessment.evidenceScore,
  locationConsistencyScore: assessment.locationConsistencyScore,
  historyScore: assessment.historyScore,
  spamConfidence: assessment.spamConfidence,
  authenticityScore: assessment.authenticityScore,
  classification: assessment.classification,
  ...CLASSIFICATION_LABELS[assessment.classification],
  spamFlags: assessment.spamFlags,
  policeDecision: assessment.policeDecision,
  policeNote: assessment.policeNote,
  createdAt: assessment.createdAt,
});

// Latest ReportAssessment per reporter, as a Map<userId, assessment>.
const getLatestAssessmentByUser = async () => {
  const rows = await ReportAssessment.aggregate([
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$reporterId', latest: { $first: '$$ROOT' } } },
  ]);
  return new Map(rows.map((r) => [r._id.toString(), r.latest]));
};

// GET /api/trust/profiles (police/admin) - Feature 4's table
const getProfiles = catchAsync(async (req, res) => {
  const [profiles, latestByUser] = await Promise.all([TrustProfile.find().populate('userId', 'name email'), getLatestAssessmentByUser()]);

  const payload = profiles
    .map((p) => toProfilePayload(p, p.userId, latestByUser.get(p.userId._id.toString())))
    .sort((a, b) => a.trustScore - b.trustScore);

  res.status(200).json(payload);
});

// GET /api/trust/profiles/:userId (police/admin) - Feature 9's citizen history
const getProfileDetail = catchAsync(async (req, res, next) => {
  const [profile, user, timeline] = await Promise.all([
    TrustProfile.findOne({ userId: req.params.userId }),
    User.findById(req.params.userId, 'name email phone'),
    ReportAssessment.find({ reporterId: req.params.userId }).sort({ createdAt: -1 }).limit(100),
  ]);

  if (!profile || !user) {
    return next(new AppError('Citizen not found', 404));
  }

  res.status(200).json({
    profile: toProfilePayload(profile, user, timeline[0]),
    timeline: timeline.map(toAssessmentPayload),
  });
});

// GET /api/trust/reports (police/admin)
const getReports = catchAsync(async (req, res) => {
  const filter = {};
  if (req.query.classification) filter.classification = req.query.classification;
  if (req.query.policeDecision) filter.policeDecision = req.query.policeDecision;

  const reports = await ReportAssessment.find(filter).populate('reporterId', 'name').sort({ createdAt: -1 }).limit(200);
  res.status(200).json(reports.map(toAssessmentPayload));
});

// PATCH /api/trust/reports/:id/review (police/admin) - Feature 5
const reviewReport = catchAsync(async (req, res, next) => {
  const { decision, note } = req.body;
  const validDecisions = ['genuine', 'fake', 'needs_investigation', 'accidental_trigger'];
  if (!validDecisions.includes(decision)) {
    return next(new AppError(`decision must be one of: ${validDecisions.join(', ')}`, 400));
  }

  const assessment = await ReportAssessment.findById(req.params.id);
  if (!assessment) {
    return next(new AppError('Report assessment not found', 404));
  }

  assessment.policeDecision = decision;
  assessment.policeNote = note || undefined;
  assessment.reviewedBy = req.user.id;
  assessment.reviewedAt = new Date();
  await assessment.save();

  const trustProfile = await TrustProfile.findOne({ userId: assessment.reporterId });
  if (trustProfile) {
    if (decision === 'genuine') {
      trustProfile.verifiedReports += 1;
      await applyTrustDelta(trustProfile, 'police_confirmed_genuine');
    } else if (decision === 'fake') {
      trustProfile.falseReports += 1;
      await applyTrustDelta(trustProfile, trustProfile.falseReports >= 2 ? 'multiple_fake' : 'false_report');
    }
    // needs_investigation / accidental_trigger: no trust delta yet - Feature 5
    // only specifies automatic updates for the genuine/fake decisions.
    const reviewed = trustProfile.verifiedReports + trustProfile.falseReports;
    if (reviewed > 0) {
      trustProfile.averageResponseAccuracy = Math.round((trustProfile.verifiedReports / reviewed) * 100);
      await trustProfile.save();
    }
  }

  res.status(200).json(toAssessmentPayload(assessment));
});

// GET /api/trust/analytics (police/admin) - Feature 11
const getAnalytics = catchAsync(async (req, res) => {
  const [profiles, reports] = await Promise.all([TrustProfile.find().populate('userId', 'name'), ReportAssessment.find()]);

  const totalReports = reports.length;
  const verifiedReports = reports.filter((r) => r.policeDecision === 'genuine').length;
  const fakeReports = reports.filter((r) => r.policeDecision === 'fake').length;
  const spamReports = reports.filter((r) => r.classification === 'possible_spam' || r.classification === 'confirmed_fake').length;
  const blockedAccounts = profiles.filter((p) => p.restrictionLevel === 'review_mode').length;
  const averageTrustScore = profiles.length
    ? Math.round(profiles.reduce((sum, p) => sum + p.trustScore, 0) / profiles.length)
    : 100;

  const topTrusted = [...profiles]
    .sort((a, b) => b.trustScore - a.trustScore)
    .slice(0, 5)
    .map((p) => ({ name: p.userId?.name, trustScore: p.trustScore }));
  const mostSuspicious = [...profiles]
    .sort((a, b) => a.trustScore - b.trustScore)
    .slice(0, 5)
    .map((p) => ({ name: p.userId?.name, trustScore: p.trustScore }));

  const dayMs = 24 * 60 * 60 * 1000;
  const bucketTrend = (days, bucketMs) => {
    const buckets = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      const start = Date.now() - (i + 1) * bucketMs;
      const end = Date.now() - i * bucketMs;
      buckets.push({
        label: new Date(end).toLocaleDateString(),
        count: reports.filter((r) => {
          const t = new Date(r.createdAt).getTime();
          return t >= start && t < end && (r.classification === 'possible_spam' || r.classification === 'confirmed_fake');
        }).length,
      });
    }
    return buckets;
  };

  res.status(200).json({
    totalReports,
    verifiedReports,
    fakeReports,
    spamReports,
    blockedAccounts,
    averageTrustScore,
    topTrustedCitizens: topTrusted,
    mostSuspiciousAccounts: mostSuspicious,
    dailySpamTrend: bucketTrend(7, dayMs),
    weeklySpamTrend: bucketTrend(8, 7 * dayMs),
    monthlySpamTrend: bucketTrend(6, 30 * dayMs),
  });
});

// POST /api/trust/otp/request (citizen) - Feature 6's OTP gate
const requestOtp = catchAsync(async (req, res, next) => {
  if (!req.user.phone) {
    return next(new AppError('No phone number on file - add one in your profile to request an OTP', 400));
  }
  const result = await generateAndSendOtp(req.user);
  res.status(200).json({
    message: result.sent
      ? 'A verification code has been sent to your phone.'
      : 'Could not send the SMS right now, but a code was generated - contact support if this persists.',
    sent: result.sent,
  });
});

module.exports = { getProfiles, getProfileDetail, getReports, reviewReport, getAnalytics, requestOtp };
