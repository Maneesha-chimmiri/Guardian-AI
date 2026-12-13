const SOSAlert = require('../models/SOSAlert');
const EmergencyContact = require('../models/EmergencyContact');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { sendSOSAlerts, isSmsConfigured } = require('../utils/sms');
const { sendSOSEmails, isEmailConfigured } = require('../utils/email');
const { assessReport, recordCancellation } = require('../utils/trustEngine');
const { recordDeviceSighting } = require('../utils/deviceIntelligence');
const { findBoundaryForLocation } = require('../utils/boundaryEngine');

const toAlertPayload = (alert) => ({
  _id: alert._id,
  user: alert.user && {
    _id: alert.user._id,
    name: alert.user.name,
    phone: alert.user.phone,
  },
  lat: alert.lat,
  lng: alert.lng,
  message: alert.message,
  status: alert.status,
  boundaryId: alert.boundaryId,
  withinJurisdiction: alert.withinJurisdiction,
  createdAt: alert.createdAt,
});

// POST /api/sos
// SOS is never gated by trust/restriction state (see utils/trustEngine.js
// header comment) - the alert is always created first and unconditionally.
// It's still run through the AI Decision Engine afterwards purely for police
// dashboard visibility.
const createAlert = catchAsync(async (req, res, next) => {
  const { lat, lng, message, locationSource, locationCapturedAt } = req.body;

  if (lat === undefined || lng === undefined) {
    return next(new AppError('lat and lng are required', 400));
  }

  const boundary = await findBoundaryForLocation(lat, lng);

  const alert = await SOSAlert.create({
    user: req.user.id,
    lat,
    lng,
    message: message || undefined,
    locationSource: locationSource === 'last_known' ? 'last_known' : 'current',
    locationCapturedAt: locationCapturedAt && !isNaN(new Date(locationCapturedAt)) ? new Date(locationCapturedAt) : undefined,
    status: 'active',
    boundaryId: boundary ? boundary._id : null,
    withinJurisdiction: Boolean(boundary),
  });

  await alert.populate('user', 'name phone');

  const io = req.app.get('io');
  if (io) {
    io.to('police').emit('sos:new', toAlertPayload(alert));
  }

  const deviceId = req.headers['x-device-id'];
  const { assessment } = await assessReport({
    reporterId: req.user.id,
    sourceType: 'sos',
    sourceId: alert._id,
    lat,
    lng,
    deviceId,
    ipAddress: req.ip,
    boundaryId: alert.boundaryId,
    evidence: { hasLiveGPS: true },
  });
  await recordDeviceSighting({ deviceId, userId: req.user.id, ip: req.ip, userAgent: req.headers['user-agent'] });
  if (io) {
    io.to('police').emit('trust:report-assessed', {
      sourceType: 'sos',
      sourceId: alert._id,
      spamConfidence: assessment.spamConfidence,
      classification: assessment.classification,
    });
  }

  const contacts = await EmergencyContact.find({ user: req.user.id });
  let smsResults = [];
  let emailResults = [];
  if (contacts.length) {
    const smsContacts = contacts.filter((c) => c.phone);
    [smsResults, emailResults] = await Promise.all([
      smsContacts.length
        ? sendSOSAlerts(smsContacts, { userName: alert.user.name, lat: alert.lat, lng: alert.lng })
        : [],
      sendSOSEmails(contacts, {
        userName: alert.user.name,
        message: alert.message,
        lat: alert.lat,
        lng: alert.lng,
        locationSource: alert.locationSource,
        triggeredAt: alert.createdAt,
      }),
    ]);
    smsResults
      .filter((r) => !r.ok)
      .forEach((r) => console.error(`[sms] Failed to alert ${r.contact} (${r.phone}): ${r.error}`));
    emailResults
      .filter((r) => !r.ok)
      .forEach((r) => console.error(`[email] Failed to alert ${r.contact} (${r.email}): ${r.error}`));
  }

  const emailFailed = emailResults.filter((r) => !r.ok);
  console.log(
    `[sos] alert ${alert._id} by ${alert.user.name}: police notified; ` +
      `emails ${emailResults.length - emailFailed.length}/${emailResults.length} sent; ` +
      `location=${alert.locationSource}`
  );

  res.status(201).json({
    ...toAlertPayload(alert),
    locationSource: alert.locationSource,
    smsEnabled: isSmsConfigured,
    contactsTotal: contacts.length,
    contactsNotified: smsResults.filter((r) => r.ok).length,
    emailEnabled: isEmailConfigured,
    emailContactsTotal: emailResults.length,
    emailsSent: emailResults.length - emailFailed.length,
    emailsFailed: emailFailed.map((r) => ({ contact: r.contact, email: r.email, error: r.error })),
    smsStatus: isSmsConfigured ? 'enabled' : 'not_configured',
  });
});

// GET /api/sos (police only) - all active alerts
const getActiveAlerts = catchAsync(async (req, res) => {
  const alerts = await SOSAlert.find({ status: 'active' })
    .populate('user', 'name phone')
    .sort({ createdAt: -1 });

  res.status(200).json(alerts.map(toAlertPayload));
});

// GET /api/sos/mine - the logged-in user's own alerts
const getMyAlerts = catchAsync(async (req, res) => {
  const alerts = await SOSAlert.find({ user: req.user.id })
    .populate('user', 'name phone')
    .sort({ createdAt: -1 });

  res.status(200).json(alerts.map(toAlertPayload));
});

// PATCH /api/sos/:id/resolve (police only)
const resolveAlert = catchAsync(async (req, res, next) => {
  const alert = await SOSAlert.findById(req.params.id);

  if (!alert) {
    return next(new AppError('Alert not found', 404));
  }

  alert.status = 'resolved';
  alert.resolvedAt = new Date();
  await alert.save();
  await alert.populate('user', 'name phone');

  const io = req.app.get('io');
  if (io) {
    io.to('police').emit('sos:resolved', { id: alert._id });
    io.to(`user:${alert.user._id || alert.user}`).emit('sos:ack', { id: alert._id });
  }

  res.status(200).json(toAlertPayload(alert));
});

// PATCH /api/sos/:id/cancel (citizen, own alert only) - "I pressed it by
// accident" / Rule 5's trigger. Feeds recordCancellation so repeated
// trigger+cancel patterns surface to police without ever blocking the
// citizen from triggering SOS again.
const cancelAlert = catchAsync(async (req, res, next) => {
  const alert = await SOSAlert.findById(req.params.id);

  if (!alert) {
    return next(new AppError('Alert not found', 404));
  }
  if (alert.user.toString() !== req.user.id) {
    return next(new AppError('You can only cancel your own SOS alert', 403));
  }
  if (alert.status !== 'active') {
    return next(new AppError('Only an active alert can be cancelled', 400));
  }

  alert.status = 'cancelled';
  alert.cancelledAt = new Date();
  await alert.save();
  await alert.populate('user', 'name phone');

  await recordCancellation({ reporterId: req.user.id, sosAlertId: alert._id });

  const io = req.app.get('io');
  if (io) {
    io.to('police').emit('sos:resolved', { id: alert._id });
  }

  res.status(200).json(toAlertPayload(alert));
});

module.exports = { createAlert, getActiveAlerts, getMyAlerts, resolveAlert, cancelAlert };
