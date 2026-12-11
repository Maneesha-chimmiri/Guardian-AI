const CrimeIncident = require('../models/CrimeIncident');
const IncidentReport = require('../models/IncidentReport');
const SOSAlert = require('../models/SOSAlert');
const MissingPersonReport = require('../models/MissingPersonReport');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { distanceMeters } = require('../utils/geo');
const { findOrCreateIncident } = require('../utils/crimeMatcher');
const {
  computeAreaRiskScore,
  computeConfidence,
  computeIncidentRiskScore,
  getRiskLevel,
  sosSignalToPoint,
  missingPersonSignalToPoint,
} = require('../utils/crimeRisk');
const { getOrCreateTrustProfile, assessReport } = require('../utils/trustEngine');
const { recordDeviceSighting } = require('../utils/deviceIntelligence');
const { verifyOtp } = require('../utils/otpService');
const PoliceBoundary = require('../models/PoliceBoundary');

const RATE_LIMIT_COOLDOWN_MS = 30 * 60 * 1000;

// Feature 6 - crime reports only, NEVER applied to SOS (see
// utils/trustEngine.js header). Writes the response itself (rather than
// calling next(AppError)) for the two states the client needs to react to
// specially (otpRequired) or show a countdown for (rate_limited); returns
// true if it already responded, so the caller should stop.
const enforceRestriction = async (req, res, trustProfile) => {
  const { restrictionLevel } = trustProfile;

  if (restrictionLevel === 'review_mode') {
    res.status(403).json({
      message: 'Your account requires police approval before submitting further reports.',
      restrictionLevel,
    });
    return true;
  }

  if (restrictionLevel === 'rate_limited' && trustProfile.lastReportAt) {
    const elapsed = Date.now() - new Date(trustProfile.lastReportAt).getTime();
    if (elapsed < RATE_LIMIT_COOLDOWN_MS) {
      const minutesLeft = Math.ceil((RATE_LIMIT_COOLDOWN_MS - elapsed) / 60000);
      res.status(429).json({
        message: `Your account is limited to one report every 30 minutes. Try again in ${minutesLeft} minute(s).`,
        restrictionLevel,
      });
      return true;
    }
  }

  if (restrictionLevel === 'otp_required') {
    const result = req.body.otpCode
      ? await verifyOtp(req.user.id, req.body.otpCode)
      : { valid: false, reason: 'missing_code' };
    if (!result.valid) {
      if (result.reason === 'locked') {
        const minutesLeft = Math.ceil((result.lockedUntil - new Date()) / 60000);
        res.status(423).json({
          message: `Too many incorrect OTP attempts. Try again in ${minutesLeft} minute(s).`,
          restrictionLevel,
        });
        return true;
      }
      res.status(403).json({
        message: 'Please verify with the OTP sent to your phone before submitting this report.',
        otpRequired: true,
        restrictionLevel,
      });
      return true;
    }
  }

  return false;
};

const HEATMAP_WINDOW_DAYS = 90;
const DEFAULT_NEARBY_RADIUS_METERS = 3000;

const SAFETY_TIPS = {
  very_high: 'Avoid this area if possible, especially after dark. Travel in groups and keep emergency contacts ready.',
  high: 'Stay alert, avoid isolated routes, and share your live location with someone you trust.',
  medium: 'Generally safe, but stay aware of your surroundings, particularly at night.',
  low: 'No significant recent activity reported nearby. Standard precautions apply.',
};

const toReportPayload = (report) => ({
  _id: report._id,
  reportedBy: report.reportedBy && {
    _id: report.reportedBy._id,
    name: report.reportedBy.name,
  },
  description: report.description,
  photos: report.photos,
  videos: report.videos,
  lat: report.lat,
  lng: report.lng,
  timestamp: report.timestamp,
  similarityScore: report.similarityScore,
  distanceFromIncident: report.distanceFromIncident,
  isSpam: report.isSpam,
});

const toIncidentPayload = (incident, reports = []) => ({
  _id: incident._id,
  crimeType: incident.crimeType,
  lat: incident.lat,
  lng: incident.lng,
  severity: incident.severity,
  riskScore: incident.riskScore,
  riskLevel: getRiskLevel(incident.riskScore)?.level,
  status: incident.status,
  reportCount: incident.reportCount,
  spamCount: incident.spamCount,
  confidence: computeConfidence(incident, reports),
  representativeDescription: incident.representativeDescription,
  firstReportedAt: incident.firstReportedAt,
  lastReportedAt: incident.lastReportedAt,
  createdAt: incident.createdAt,
  ...(reports.length ? { reports: reports.map(toReportPayload) } : {}),
});

// Read-only signals from the existing SOSAlert/MissingPersonReport collections,
// mapped into the same shape as a CrimeIncident risk point. Nothing is ever
// written back to those collections.
const getSignalPoints = async () => {
  const [alerts, missing] = await Promise.all([
    SOSAlert.find({}, 'lat lng createdAt'),
    MissingPersonReport.find({ status: 'active' }, 'lastSeenLocation createdAt'),
  ]);

  const sosPoints = alerts.filter((a) => a.lat != null && a.lng != null).map(sosSignalToPoint);
  const missingPoints = missing
    .filter((m) => m.lastSeenLocation?.lat != null && m.lastSeenLocation?.lng != null)
    .map(missingPersonSignalToPoint);

  return [...sosPoints, ...missingPoints];
};

const gridKey = (lat, lng) => `${lat.toFixed(3)},${lng.toFixed(3)}`;

// Extracted from buildStatistics()'s inline grid-building so getPatrolPriority
// can reuse the exact same zone-scoring logic without duplicating it.
const buildZoneGrid = (incidents) => {
  const grid = {};
  incidents.forEach((i) => {
    const key = gridKey(i.lat, i.lng);
    if (!grid[key]) grid[key] = { lat: i.lat, lng: i.lng, incidents: [] };
    grid[key].incidents.push(i);
  });
  return Object.values(grid)
    .map((cell) => {
      const riskScore = computeAreaRiskScore(
        cell.incidents.map((i) => ({ riskScore: i.riskScore, lastReportedAt: i.lastReportedAt }))
      );
      return {
        lat: cell.lat,
        lng: cell.lng,
        label: `Zone ${cell.lat.toFixed(3)}, ${cell.lng.toFixed(3)}`, // no street-name derivation available
        incidentCount: cell.incidents.length,
        riskScore,
        riskLevel: getRiskLevel(riskScore)?.level,
      };
    })
    .sort((a, b) => b.riskScore - a.riskScore);
};

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Shared builder behind GET /crime/statistics and GET /crime/dashboard -
// /dashboard is just a convenience endpoint that returns the same combined
// payload so the police UI can render everything from a single fetch.
const buildStatistics = async () => {
  const incidents = await CrimeIncident.find({});

  const totalReports = incidents.reduce((sum, i) => sum + i.reportCount + i.spamCount, 0);
  const uniqueIncidents = incidents.length;
  const duplicateReportsRemoved = incidents.reduce((sum, i) => sum + Math.max(i.reportCount - 1, 0), 0);
  const spamReportsFiltered = incidents.reduce((sum, i) => sum + i.spamCount, 0);

  const today = startOfDay(new Date());
  const todaysIncidents = incidents.filter((i) => new Date(i.firstReportedAt) >= today);

  const categoryMap = {};
  incidents.forEach((i) => {
    categoryMap[i.crimeType] = (categoryMap[i.crimeType] || 0) + 1;
  });
  const categoryDistribution = Object.entries(categoryMap).map(([crimeType, count]) => ({ crimeType, count }));

  const zones = buildZoneGrid(incidents);
  const mostDangerousAreas = zones.slice(0, 10);

  const todaysGrid = {};
  todaysIncidents.forEach((i) => {
    const key = gridKey(i.lat, i.lng);
    if (!todaysGrid[key]) todaysGrid[key] = { lat: i.lat, lng: i.lng, count: 0 };
    todaysGrid[key].count += 1;
  });
  const todaysHotspots = Object.values(todaysGrid).sort((a, b) => b.count - a.count).slice(0, 5);

  const monthBuckets = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - i);
    monthBuckets.push({ month: MONTH_LABELS[d.getMonth()], year: d.getFullYear(), monthIndex: d.getMonth() });
  }
  const monthlyTrend = monthBuckets.map((bucket) => ({
    month: bucket.month,
    cases: incidents.filter((i) => {
      const created = new Date(i.firstReportedAt);
      return created.getMonth() === bucket.monthIndex && created.getFullYear() === bucket.year;
    }).length,
  }));

  const recentIncidents = incidents
    .sort((a, b) => new Date(b.lastReportedAt) - new Date(a.lastReportedAt))
    .slice(0, 10)
    .map((i) => toIncidentPayload(i));

  return {
    totalReports,
    uniqueIncidents,
    duplicateReportsRemoved,
    spamReportsFiltered,
    todaysCrimeCount: todaysIncidents.length,
    todaysHotspots,
    categoryDistribution,
    mostDangerousAreas,
    monthlyTrend,
    recentIncidents,
  };
};

// POST /api/crime/report
const createReport = catchAsync(async (req, res, next) => {
  const { crimeType, lat, lng, severity, description, photos, videos } = req.body;

  if (lat === undefined || lng === undefined) {
    return next(new AppError('lat and lng are required', 400));
  }
  if (!crimeType) {
    return next(new AppError('crimeType is required', 400));
  }

  const trustProfile = await getOrCreateTrustProfile(req.user.id);
  const wasRestricted = await enforceRestriction(req, res, trustProfile);
  if (wasRestricted) return;

  const { merged, spam, incident, report } = await findOrCreateIncident({
    crimeType,
    lat,
    lng,
    severity,
    description,
    reportedBy: req.user.id,
    photos,
    videos,
  });

  const io = req.app.get('io');
  if (!spam && incident) {
    if (io) {
      const event = merged ? 'crime:incident-updated' : 'crime:incident-created';
      const payload = toIncidentPayload(incident);
      io.to('police').emit(event, payload);
      io.emit(event, payload);
    }
  }

  const deviceId = req.headers['x-device-id'];
  const { assessment } = await assessReport({
    reporterId: req.user.id,
    sourceType: 'crime_report',
    sourceId: report._id,
    lat,
    lng,
    description,
    deviceId,
    ipAddress: req.ip,
    evidence: {
      hasPhoto: Array.isArray(photos) && photos.length > 0,
      hasVideo: Array.isArray(videos) && videos.length > 0,
      hasLiveGPS: true,
    },
  });
  await recordDeviceSighting({ deviceId, userId: req.user.id, ip: req.ip, userAgent: req.headers['user-agent'] });
  if (io) {
    io.to('police').emit('trust:report-assessed', {
      sourceType: 'crime_report',
      sourceId: report._id,
      spamConfidence: assessment.spamConfidence,
      classification: assessment.classification,
    });
  }

  res.status(201).json({
    spam,
    merged,
    incident: incident ? toIncidentPayload(incident) : null,
    report: toReportPayload(report),
    trust: { spamConfidence: assessment.spamConfidence, classification: assessment.classification },
  });
});

// POST /api/crime/merge (police only) - manually force-merge two incidents
const mergeIncidents = catchAsync(async (req, res, next) => {
  const { primaryId, secondaryId } = req.body;

  if (!primaryId || !secondaryId || primaryId === secondaryId) {
    return next(new AppError('primaryId and a different secondaryId are required', 400));
  }

  const [primary, secondary] = await Promise.all([
    CrimeIncident.findById(primaryId),
    CrimeIncident.findById(secondaryId),
  ]);

  if (!primary || !secondary) {
    return next(new AppError('Incident not found', 404));
  }

  await IncidentReport.updateMany({ incident: secondary._id }, { incident: primary._id });

  primary.reportCount += secondary.reportCount;
  primary.spamCount += secondary.spamCount;
  primary.lastReportedAt = new Date(
    Math.max(new Date(primary.lastReportedAt).getTime(), new Date(secondary.lastReportedAt).getTime())
  );
  primary.riskScore = computeIncidentRiskScore(primary);
  await primary.save();
  await CrimeIncident.findByIdAndDelete(secondary._id);

  const io = req.app.get('io');
  if (io) {
    io.to('police').emit('crime:incident-updated', toIncidentPayload(primary));
  }

  res.status(200).json(toIncidentPayload(primary));
});

// GET /api/crime/incidents (police only) - filterable list
const getIncidents = catchAsync(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.crimeType) filter.crimeType = req.query.crimeType;

  const incidents = await CrimeIncident.find(filter).sort({ lastReportedAt: -1 }).limit(200);
  res.status(200).json(incidents.map((i) => toIncidentPayload(i)));
});

// GET /api/crime/heatmap - weighted points for the Leaflet heat layer
const getHeatmap = catchAsync(async (req, res) => {
  const since = new Date(Date.now() - HEATMAP_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const incidents = await CrimeIncident.find(
    { lastReportedAt: { $gte: since }, status: { $ne: 'false_report' } },
    'lat lng riskScore crimeType severity'
  );
  const signals = await getSignalPoints();

  const points = [...incidents, ...signals]
    .filter((p) => p.lat != null && p.lng != null)
    .map((p) => ({
      lat: p.lat,
      lng: p.lng,
      intensity: p.riskScore / 100,
      crimeType: p.crimeType,
      severity: p.severity,
    }));

  res.status(200).json(points);
});

// GET /api/crime/statistics (police only)
const getStatistics = catchAsync(async (req, res) => {
  res.status(200).json(await buildStatistics());
});

// GET /api/crime/dashboard (police only)
const getDashboard = catchAsync(async (req, res) => {
  res.status(200).json(await buildStatistics());
});

// GET /api/crime/nearby?lat=&lng=&radiusMeters= - citizen area risk
const getNearby = catchAsync(async (req, res, next) => {
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  const radiusMeters = parseFloat(req.query.radiusMeters) || DEFAULT_NEARBY_RADIUS_METERS;

  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    return next(new AppError('lat and lng are required', 400));
  }

  const boxDeg = radiusMeters / 111000 + 0.01;
  const candidates = await CrimeIncident.find({
    lat: { $gte: lat - boxDeg, $lte: lat + boxDeg },
    lng: { $gte: lng - boxDeg, $lte: lng + boxDeg },
    status: { $ne: 'false_report' },
  });
  const nearbyIncidents = candidates.filter((i) => distanceMeters(lat, lng, i.lat, i.lng) <= radiusMeters);
  const nearbySignals = (await getSignalPoints()).filter(
    (s) => distanceMeters(lat, lng, s.lat, s.lng) <= radiusMeters
  );

  const riskScore = computeAreaRiskScore([
    ...nearbyIncidents.map((i) => ({ riskScore: i.riskScore, lastReportedAt: i.lastReportedAt })),
    ...nearbySignals.map((s) => ({ riskScore: s.riskScore, lastReportedAt: s.lastReportedAt })),
  ]);
  const riskLevel = getRiskLevel(riskScore);

  const crimeTypeCounts = {};
  nearbyIncidents.forEach((i) => {
    crimeTypeCounts[i.crimeType] = (crimeTypeCounts[i.crimeType] || 0) + 1;
  });
  const commonCrimeTypes = Object.entries(crimeTypeCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([crimeType, count]) => ({ crimeType, count }));

  const recentIncidents = nearbyIncidents
    .sort((a, b) => new Date(b.lastReportedAt) - new Date(a.lastReportedAt))
    .slice(0, 10)
    .map((i) => toIncidentPayload(i));

  res.status(200).json({
    riskScore,
    riskLevel: riskLevel.level,
    riskColor: riskLevel.color,
    radiusMeters,
    commonCrimeTypes,
    recentIncidents,
    safetyRecommendation: SAFETY_TIPS[riskLevel.level],
  });
});

// GET /api/crime/patrol-priority?boundaryId=&limit= (police/admin) - ranked
// list of the highest-risk zones inside a police officer's own jurisdiction.
// Deliberately NOT route optimization/pathfinding - just risk-ranked areas to
// prioritize, reusing the exact same zone-grid scoring buildStatistics()'s
// mostDangerousAreas already uses (via buildZoneGrid above).
const getPatrolPriority = catchAsync(async (req, res, next) => {
  const { boundaryId } = req.query;
  if (!boundaryId) return next(new AppError('boundaryId is required', 400));
  const limit = Math.min(parseInt(req.query.limit, 10) || 10, 25);

  const boundary = await PoliceBoundary.findById(boundaryId);
  if (!boundary) return next(new AppError('Boundary not found', 404));

  const incidents = await CrimeIncident.find({ status: { $ne: 'false_report' } });
  const allZones = buildZoneGrid(incidents);

  // Real point-in-circle containment against the ONE requested boundary -
  // NOT "nearest boundary among all of them" (that proxy breaks down badly
  // when boundaries are sparse: a zone on the other side of the world would
  // still have a "nearest" boundary, however irrelevant). We already know
  // exactly which boundary was asked for, so just check membership directly.
  const withinBoundary = allZones.filter(
    (zone) => distanceMeters(zone.lat, zone.lng, boundary.centerLat, boundary.centerLng) <= boundary.radiusKm * 1000
  );

  const patrolList = withinBoundary.slice(0, limit).map((zone, idx) => ({
    rank: idx + 1,
    lat: zone.lat,
    lng: zone.lng,
    label: zone.label,
    riskScore: zone.riskScore,
    riskLevel: zone.riskLevel,
    incidentCount: zone.incidentCount,
  }));

  res.status(200).json({ boundaryId, totalZonesInBoundary: withinBoundary.length, patrolList });
});

// GET /api/crime/incident/:id (police only) - full detail + witness reports
const getIncidentById = catchAsync(async (req, res, next) => {
  const incident = await CrimeIncident.findById(req.params.id);
  if (!incident) {
    return next(new AppError('Incident not found', 404));
  }

  const reports = await IncidentReport.find({ incident: incident._id, isSpam: false })
    .populate('reportedBy', 'name phone')
    .sort({ timestamp: 1 });

  res.status(200).json(toIncidentPayload(incident, reports));
});

module.exports = {
  createReport,
  mergeIncidents,
  getIncidents,
  getHeatmap,
  getStatistics,
  getDashboard,
  getNearby,
  getIncidentById,
  getPatrolPriority,
};
