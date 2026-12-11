const IntelligenceCase = require('../models/IntelligenceCase');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { assessReport } = require('../utils/trustEngine');
const { recordDeviceSighting } = require('../utils/deviceIntelligence');
const { notifyCitizen } = require('../utils/notifications');
const {
  generateCaseId,
  priorityForIncidentType,
  canTransition,
  isLocked,
  pushTimeline,
} = require('../utils/intelligenceCaseEngine');

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const NOTIFY_TYPE_BY_STATUS = {
  investigation_started: 'investigation_started',
  action_taken: 'action_taken',
};

// Anonymous cases withhold citizen identity from the police-facing payload -
// the owning citizen's own view (forPolice:false) always sees their own details.
const toCasePayload = (c, { forPolice = false } = {}) => {
  const citizenVisible = !forPolice || !c.isAnonymous;
  return {
    _id: c._id,
    caseId: c.caseId,
    citizen: citizenVisible ? { _id: c.reportedBy?._id, name: c.reportedBy?.name, phone: c.reportedBy?.phone } : null,
    isAnonymous: c.isAnonymous,
    incidentType: c.incidentType,
    title: c.title,
    description: c.description,
    lat: c.lat,
    lng: c.lng,
    occurredAt: c.occurredAt,
    photos: c.photos,
    videos: c.videos,
    audio: c.audio,
    priority: c.priority,
    status: c.status,
    assignedOfficer: c.assignedOfficer && { _id: c.assignedOfficer._id, name: c.assignedOfficer.name },
    assignedAt: c.assignedAt,
    verification: c.verification,
    resolution: c.resolution,
    rejection: c.rejection,
    feedback: c.feedback,
    timeline: c.timeline,
    aiConfidence: c.aiConfidence,
    trustScoreAtSubmission: c.trustScoreAtSubmission,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
};

const requireAssignedOfficer = (caseDoc, req) => {
  if (req.user.role === 'admin') return null;
  const assignedId = caseDoc.assignedOfficer?._id || caseDoc.assignedOfficer;
  if (!assignedId || assignedId.toString() !== req.user.id) {
    return new AppError('Only the assigned officer can perform this action', 403);
  }
  return null;
};

const requireUnlocked = (caseDoc) =>
  isLocked(caseDoc) ? new AppError('This case is resolved/rejected and can no longer be edited', 400) : null;

// POST /api/intelligence-cases (citizen) - Feature 1
const createCase = catchAsync(async (req, res, next) => {
  const { incidentType, title, description, lat, lng, occurredAt, photos, videos, audio, isAnonymous } = req.body;

  if (!incidentType || !title || !description) {
    return next(new AppError('incidentType, title and description are required', 400));
  }

  const caseDoc = await IntelligenceCase.create({
    caseId: await generateCaseId(),
    reportedBy: req.user.id,
    isAnonymous: !!isAnonymous,
    incidentType,
    title,
    description,
    lat,
    lng,
    occurredAt,
    photos,
    videos,
    audio,
    priority: priorityForIncidentType(incidentType),
  });

  const deviceId = req.headers['x-device-id'];
  const { assessment } = await assessReport({
    reporterId: req.user.id,
    sourceType: 'intelligence_case',
    sourceId: caseDoc._id,
    lat,
    lng,
    description: `${title} ${description}`,
    deviceId,
    ipAddress: req.ip,
    evidence: {
      hasPhoto: Array.isArray(photos) && photos.length > 0,
      hasVideo: Array.isArray(videos) && videos.length > 0,
      hasAudio: Array.isArray(audio) && audio.length > 0,
      hasLiveGPS: lat != null && lng != null,
    },
  });
  await recordDeviceSighting({ deviceId, userId: req.user.id, ip: req.ip, userAgent: req.headers['user-agent'] });

  caseDoc.aiConfidence = 100 - assessment.spamConfidence;
  caseDoc.trustScoreAtSubmission = assessment.trustScoreAtSubmission;
  await caseDoc.save();
  await caseDoc.populate('reportedBy', 'name phone');

  const io = req.app.get('io');
  if (io) io.to('police').emit('intelligence-case:new', toCasePayload(caseDoc, { forPolice: true }));

  res.status(201).json(toCasePayload(caseDoc));
});

// GET /api/intelligence-cases/officers/list (police/admin) - populates the
// "Assign Officer" picker (Feature 2).
const getOfficersList = catchAsync(async (req, res) => {
  const officers = await User.find({ role: 'police' }, 'name email').sort({ name: 1 });
  res.status(200).json(officers);
});

// GET /api/intelligence-cases (police/admin) - Feature 2
const getCases = catchAsync(async (req, res) => {
  const filter = {};
  ['status', 'priority', 'incidentType', 'assignedOfficer'].forEach((field) => {
    if (req.query[field]) filter[field] = req.query[field];
  });

  const cases = await IntelligenceCase.find(filter)
    .populate('reportedBy', 'name phone')
    .populate('assignedOfficer', 'name')
    .sort({ createdAt: -1 })
    .limit(200);

  res.status(200).json(cases.map((c) => toCasePayload(c, { forPolice: true })));
});

// GET /api/intelligence-cases/mine (citizen) - Feature 10
const getMyCases = catchAsync(async (req, res) => {
  const cases = await IntelligenceCase.find({ reportedBy: req.user.id })
    .populate('assignedOfficer', 'name')
    .sort({ createdAt: -1 });

  res.status(200).json(cases.map((c) => toCasePayload(c)));
});

// GET /api/intelligence-cases/:id
const getCaseById = catchAsync(async (req, res, next) => {
  const caseDoc = await IntelligenceCase.findById(req.params.id)
    .populate('reportedBy', 'name phone')
    .populate('assignedOfficer', 'name')
    .populate('timeline.officer', 'name')
    .populate('verification.verifiedBy', 'name')
    .populate('resolution.resolvedBy', 'name');

  if (!caseDoc) {
    return next(new AppError('Case not found', 404));
  }

  const isOwner = caseDoc.reportedBy._id.toString() === req.user.id;
  const isPoliceOrAdmin = ['police', 'admin'].includes(req.user.role);
  if (!isOwner && !isPoliceOrAdmin) {
    return next(new AppError('You do not have permission to view this case', 403));
  }

  res.status(200).json(toCasePayload(caseDoc, { forPolice: !isOwner }));
});

// PATCH /api/intelligence-cases/:id/assign (police/admin)
const assignCase = catchAsync(async (req, res, next) => {
  const caseDoc = await IntelligenceCase.findById(req.params.id);
  if (!caseDoc) return next(new AppError('Case not found', 404));

  const lockError = requireUnlocked(caseDoc);
  if (lockError) return next(lockError);

  const officerId = req.body.officerId || req.user.id;
  const officer = await User.findById(officerId);
  if (!officer || officer.role !== 'police') {
    return next(new AppError('officerId must be an existing police officer', 400));
  }

  const isFirstAssignment = !caseDoc.assignedOfficer;
  caseDoc.assignedOfficer = officerId;
  caseDoc.assignedAt = new Date();
  if (caseDoc.status === 'new') caseDoc.status = 'under_review';
  pushTimeline(caseDoc, caseDoc.status, req.user.id, `Assigned to ${officer.name}`);
  await caseDoc.save();

  const io = req.app.get('io');
  if (isFirstAssignment) {
    await notifyCitizen(io, caseDoc.reportedBy, 'case_accepted', {
      title: 'Your report has been accepted',
      message: `Case ${caseDoc.caseId} is now under review.`,
      caseId: caseDoc._id,
    });
  }
  await notifyCitizen(io, caseDoc.reportedBy, 'officer_assigned', {
    title: 'An officer has been assigned',
    message: `Officer ${officer.name} is now handling case ${caseDoc.caseId}.`,
    caseId: caseDoc._id,
  });
  if (io) io.to('police').emit('intelligence-case:updated', toCasePayload(caseDoc, { forPolice: true }));

  res.status(200).json(toCasePayload(caseDoc, { forPolice: true }));
});

// PATCH /api/intelligence-cases/:id/verify (assigned officer only) - Feature 3
const verifyCase = catchAsync(async (req, res, next) => {
  const { callStatus, callDurationSeconds, result, notes } = req.body;
  const validResults = ['confirmed', 'false_information', 'unable_to_contact', 'needs_further_investigation'];
  if (!validResults.includes(result)) {
    return next(new AppError(`result must be one of: ${validResults.join(', ')}`, 400));
  }

  const caseDoc = await IntelligenceCase.findById(req.params.id);
  if (!caseDoc) return next(new AppError('Case not found', 404));

  const lockError = requireUnlocked(caseDoc);
  if (lockError) return next(lockError);
  const permissionError = requireAssignedOfficer(caseDoc, req);
  if (permissionError) return next(permissionError);

  caseDoc.verification = {
    callStatus: callStatus || 'completed',
    callDurationSeconds,
    result,
    notes,
    verifiedBy: req.user.id,
    verifiedAt: new Date(),
  };
  if (result === 'confirmed' && caseDoc.status === 'under_review') {
    caseDoc.status = 'citizen_verified';
  }
  pushTimeline(caseDoc, caseDoc.status, req.user.id, `Verification call: ${result}`);
  await caseDoc.save();

  const io = req.app.get('io');
  await notifyCitizen(io, caseDoc.reportedBy, 'police_called', {
    title: 'An officer contacted you',
    message: `Case ${caseDoc.caseId}: verification call result recorded.`,
    caseId: caseDoc._id,
  });
  if (io) io.to('police').emit('intelligence-case:updated', toCasePayload(caseDoc, { forPolice: true }));

  res.status(200).json(toCasePayload(caseDoc, { forPolice: true }));
});

// PATCH /api/intelligence-cases/:id/status (assigned officer only) - Feature 4
const updateStatus = catchAsync(async (req, res, next) => {
  const { status, notes } = req.body;

  const caseDoc = await IntelligenceCase.findById(req.params.id);
  if (!caseDoc) return next(new AppError('Case not found', 404));

  const lockError = requireUnlocked(caseDoc);
  if (lockError) return next(lockError);
  const permissionError = requireAssignedOfficer(caseDoc, req);
  if (permissionError) return next(permissionError);

  if (!canTransition(caseDoc.status, status)) {
    return next(new AppError(`Cannot move a case from "${caseDoc.status}" to "${status}"`, 400));
  }

  caseDoc.status = status;
  pushTimeline(caseDoc, status, req.user.id, notes);
  await caseDoc.save();

  const io = req.app.get('io');
  const notifyType = NOTIFY_TYPE_BY_STATUS[status];
  if (notifyType) {
    await notifyCitizen(io, caseDoc.reportedBy, notifyType, {
      title: notifyType === 'investigation_started' ? 'Investigation started' : 'Action taken',
      message: `Case ${caseDoc.caseId} status updated to "${status.replace(/_/g, ' ')}".`,
      caseId: caseDoc._id,
    });
  }
  if (io) io.to('police').emit('intelligence-case:updated', toCasePayload(caseDoc, { forPolice: true }));

  res.status(200).json(toCasePayload(caseDoc, { forPolice: true }));
});

// POST /api/intelligence-cases/:id/resolve (assigned officer only) - Feature 5
const resolveCase = catchAsync(async (req, res, next) => {
  const caseDoc = await IntelligenceCase.findById(req.params.id);
  if (!caseDoc) return next(new AppError('Case not found', 404));

  const lockError = requireUnlocked(caseDoc);
  if (lockError) return next(lockError);
  const permissionError = requireAssignedOfficer(caseDoc, req);
  if (permissionError) return next(permissionError);

  const {
    summary,
    actionTaken,
    suspectArrested,
    evidenceCollected,
    firRegistered,
    citizenSafe,
    additionalNotes,
    photos,
    documents,
    firDocument,
    officerSignature,
  } = req.body;

  if (!summary || !actionTaken) {
    return next(new AppError('summary and actionTaken are required', 400));
  }

  caseDoc.resolution = {
    summary,
    actionTaken,
    suspectArrested: !!suspectArrested,
    evidenceCollected: !!evidenceCollected,
    firRegistered: !!firRegistered,
    citizenSafe: !!citizenSafe,
    additionalNotes,
    photos,
    documents,
    firDocument,
    officerSignature,
    resolvedBy: req.user.id,
    resolvedAt: new Date(),
  };
  caseDoc.status = 'resolved';
  pushTimeline(caseDoc, 'resolved', req.user.id, summary);
  await caseDoc.save();

  const io = req.app.get('io');
  await notifyCitizen(io, caseDoc.reportedBy, 'case_resolved', {
    title: 'Your case has been resolved',
    message: `Case ${caseDoc.caseId} has been investigated by Officer ${req.user.name}. ${summary}`,
    caseId: caseDoc._id,
  });
  await notifyCitizen(io, caseDoc.reportedBy, 'feedback_requested', {
    title: 'Rate the police response',
    message: `Would you like to rate how case ${caseDoc.caseId} was handled?`,
    caseId: caseDoc._id,
  });
  if (io) io.to('police').emit('intelligence-case:updated', toCasePayload(caseDoc, { forPolice: true }));

  res.status(200).json(toCasePayload(caseDoc, { forPolice: true }));
});

// POST /api/intelligence-cases/:id/reject (assigned officer/admin)
const rejectCase = catchAsync(async (req, res, next) => {
  const { reason } = req.body;

  const caseDoc = await IntelligenceCase.findById(req.params.id);
  if (!caseDoc) return next(new AppError('Case not found', 404));

  const lockError = requireUnlocked(caseDoc);
  if (lockError) return next(lockError);
  const permissionError = requireAssignedOfficer(caseDoc, req);
  if (permissionError) return next(permissionError);

  caseDoc.rejection = { reason, rejectedBy: req.user.id, rejectedAt: new Date() };
  caseDoc.status = 'rejected';
  pushTimeline(caseDoc, 'rejected', req.user.id, reason);
  await caseDoc.save();

  const io = req.app.get('io');
  await notifyCitizen(io, caseDoc.reportedBy, 'case_rejected', {
    title: 'Case update',
    message: `Case ${caseDoc.caseId} was closed: ${reason || 'no further action'}.`,
    caseId: caseDoc._id,
  });
  if (io) io.to('police').emit('intelligence-case:updated', toCasePayload(caseDoc, { forPolice: true }));

  res.status(200).json(toCasePayload(caseDoc, { forPolice: true }));
});

// POST /api/intelligence-cases/:id/feedback (owning citizen) - Feature 7/13
const submitFeedback = catchAsync(async (req, res, next) => {
  const caseDoc = await IntelligenceCase.findById(req.params.id);
  if (!caseDoc) return next(new AppError('Case not found', 404));

  if (caseDoc.reportedBy.toString() !== req.user.id) {
    return next(new AppError('You can only give feedback on your own case', 403));
  }
  if (caseDoc.status !== 'resolved') {
    return next(new AppError('Feedback can only be submitted once the case is resolved', 400));
  }

  const { satisfactionRating, responseSpeedRating, issueResolved, officerBehaviorRating, wouldReportAgain, comments } =
    req.body;

  caseDoc.feedback = {
    satisfactionRating,
    responseSpeedRating,
    issueResolved,
    officerBehaviorRating,
    wouldReportAgain,
    comments,
    submittedAt: new Date(),
  };
  await caseDoc.save();

  const io = req.app.get('io');
  if (io) io.to('police').emit('intelligence-case:feedback', { caseId: caseDoc._id, satisfactionRating });

  res.status(200).json(toCasePayload(caseDoc));
});

// GET /api/intelligence-cases/analytics/officers (police/admin) - Feature 9
const getOfficerAnalytics = catchAsync(async (req, res) => {
  const cases = await IntelligenceCase.find({ assignedOfficer: { $ne: null } }).populate('assignedOfficer', 'name');

  const byOfficer = new Map();
  cases.forEach((c) => {
    const key = c.assignedOfficer._id.toString();
    if (!byOfficer.has(key)) byOfficer.set(key, { officerId: key, name: c.assignedOfficer.name, cases: [] });
    byOfficer.get(key).cases.push(c);
  });

  const average = (values) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null);

  const officerStats = Array.from(byOfficer.values()).map(({ officerId, name, cases: officerCases }) => {
    const resolved = officerCases.filter((c) => c.status === 'resolved');
    const ratings = resolved.map((c) => c.feedback?.satisfactionRating).filter((r) => typeof r === 'number');
    const responseTimes = officerCases
      .filter((c) => c.assignedAt)
      .map((c) => (new Date(c.assignedAt) - new Date(c.createdAt)) / 60000);
    const resolutionTimes = resolved
      .filter((c) => c.resolution?.resolvedAt)
      .map((c) => (new Date(c.resolution.resolvedAt) - new Date(c.createdAt)) / 60000);
    const satisfiedCount = resolved.filter((c) => c.feedback?.issueResolved === 'yes').length;

    return {
      officerId,
      name,
      totalAssigned: officerCases.length,
      resolved: resolved.length,
      averageRating: average(ratings),
      averageResponseTimeMinutes: responseTimes.length ? Math.round(average(responseTimes)) : null,
      averageResolutionTimeMinutes: resolutionTimes.length ? Math.round(average(resolutionTimes)) : null,
      satisfactionRate: resolved.length ? Math.round((satisfiedCount / resolved.length) * 100) : null,
    };
  });

  const topPerformers = [...officerStats]
    .filter((o) => o.averageRating != null)
    .sort((a, b) => b.averageRating - a.averageRating)
    .slice(0, 5);

  const monthBuckets = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    monthBuckets.push({ month: MONTH_LABELS[d.getMonth()], year: d.getFullYear(), monthIndex: d.getMonth() });
  }
  const monthlyPerformance = monthBuckets.map((bucket) => ({
    month: bucket.month,
    resolved: cases.filter((c) => {
      if (c.status !== 'resolved' || !c.resolution?.resolvedAt) return false;
      const resolvedAt = new Date(c.resolution.resolvedAt);
      return resolvedAt.getMonth() === bucket.monthIndex && resolvedAt.getFullYear() === bucket.year;
    }).length,
  }));

  res.status(200).json({ officers: officerStats, topPerformers, monthlyPerformance });
});

module.exports = {
  createCase,
  getOfficersList,
  getCases,
  getMyCases,
  getCaseById,
  assignCase,
  verifyCase,
  updateStatus,
  resolveCase,
  rejectCase,
  submitFeedback,
  getOfficerAnalytics,
};
