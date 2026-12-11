// Admin-facing side of the Police Identity Verification system (Step 6).
// Registration + the automated verification pipeline itself now lives in
// authController.js#signupPolice - it runs at signup time, before any
// account exists, so it doesn't belong behind requireAuth here.
const PoliceVerification = require('../models/PoliceVerification');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

const toVerificationPayload = (verification, { includeImages = false } = {}) => ({
  _id: verification._id,
  officerId: verification.officerId,
  policeId: verification.policeId,
  name: verification.name,
  rank: verification.rank,
  station: verification.station,
  officialEmail: verification.officialEmail,
  mobile: verification.mobile,
  aadhaar: verification.aadhaar,
  verificationStatus: verification.verificationStatus,
  verificationScore: verification.verificationScore,
  faceMatchScore: verification.faceMatchScore,
  adminApproval: verification.adminApproval,
  adminNote: verification.adminNote,
  reviewedBy: verification.reviewedBy,
  reviewedAt: verification.reviewedAt,
  flagged: verification.flagged,
  flagReasons: verification.flagReasons,
  createdAt: verification.createdAt,
  ...(includeImages ? { idCardImage: verification.idCardImage, selfieImage: verification.selfieImage } : {}),
});

// GET /api/police-verification/pending (admin only)
const getPending = catchAsync(async (req, res) => {
  const list = await PoliceVerification.find({ verificationStatus: { $in: ['verified', 'pending'] }, adminApproval: 'pending' })
    .populate('officerId', 'name email')
    .sort({ createdAt: 1 });
  res.status(200).json(list.map((v) => toVerificationPayload(v)));
});

// GET /api/police-verification/flagged (admin only)
const getFlagged = catchAsync(async (req, res) => {
  const list = await PoliceVerification.find({ flagged: true })
    .populate('officerId', 'name email')
    .sort({ createdAt: -1 });
  res.status(200).json(list.map((v) => toVerificationPayload(v)));
});

// GET /api/police-verification/:id (admin only)
const getById = catchAsync(async (req, res, next) => {
  const verification = await PoliceVerification.findById(req.params.id).populate('officerId', 'name email');
  if (!verification) {
    return next(new AppError('Verification record not found', 404));
  }
  res.status(200).json(toVerificationPayload(verification, { includeImages: true }));
});

// PATCH /api/police-verification/:id/approve (admin only)
const approve = catchAsync(async (req, res, next) => {
  const verification = await PoliceVerification.findById(req.params.id);
  if (!verification) {
    return next(new AppError('Verification record not found', 404));
  }
  if (!['verified', 'pending'].includes(verification.verificationStatus)) {
    return next(new AppError('This application was already auto-rejected and cannot be approved', 400));
  }

  verification.adminApproval = 'approved';
  verification.reviewedBy = req.user.id;
  verification.reviewedAt = new Date();
  await verification.save();

  await User.findByIdAndUpdate(verification.officerId, { role: 'police' });

  res.status(200).json(toVerificationPayload(verification));
});

// PATCH /api/police-verification/:id/reject (admin only)
const reject = catchAsync(async (req, res, next) => {
  const { reason } = req.body;
  const verification = await PoliceVerification.findById(req.params.id);
  if (!verification) {
    return next(new AppError('Verification record not found', 404));
  }

  verification.adminApproval = 'rejected';
  verification.adminNote = reason || undefined;
  verification.reviewedBy = req.user.id;
  verification.reviewedAt = new Date();
  await verification.save();

  res.status(200).json(toVerificationPayload(verification));
});

module.exports = { getPending, getFlagged, getById, approve, reject };
