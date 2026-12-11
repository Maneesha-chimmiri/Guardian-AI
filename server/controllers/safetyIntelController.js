const SOSAlert = require('../models/SOSAlert');
const CrimeIncident = require('../models/CrimeIncident');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { distanceMeters } = require('../utils/geo');
const { computeAreaRiskScore, getRiskLevel } = require('../utils/crimeRisk');
const { findNearestBoundary } = require('../utils/boundaryEngine');

const DEFAULT_RADIUS_METERS = 3000;
const NIGHT_START_HOUR = 21; // 9pm
const NIGHT_END_HOUR = 5; // 5am

// Capped so a far-away boundary never dominates the blended score - this is
// a soft "police presence" signal, not the primary risk driver.
const MAX_BOUNDARY_CONTRIBUTION = 15;
const BOUNDARY_FULL_PENALTY_METERS = 5000;

const isNightHour = (date) => {
  const hour = date.getHours();
  return hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;
};

const boundaryDistanceContribution = (meters) => {
  if (meters == null) return 0; // fail open - no boundary data, contribute nothing
  return Math.round(Math.min(1, meters / BOUNDARY_FULL_PENALTY_METERS) * MAX_BOUNDARY_CONTRIBUTION);
};

// GET /api/safety-intel/risk?lat=&lng=&radiusMeters=
// Blends three components into one Night Safety score:
//  1. SOS-alert density + time-of-day (the original formula, unchanged)
//  2. Nearby crime-incident risk, reusing crimeRisk.js exactly as
//     crimeController.js#getNearby already does for the Crime Intelligence page
//  3. Distance to the nearest police jurisdiction boundary (capped contribution)
// Deliberately NOT factored in (no real data source exists, and fabricating
// one would be dishonest for a safety-critical score): street lighting, crowd
// density, road isolation, weather. "Nearby hospitals" is also skipped here -
// that data only exists via a live client-side Overpass call
// (client/src/services/mapService.js); duplicating it server-side would add
// latency/reliability risk to this score for marginal benefit.
const getAreaRisk = catchAsync(async (req, res, next) => {
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  const radiusMeters = parseFloat(req.query.radiusMeters) || DEFAULT_RADIUS_METERS;

  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    return next(new AppError('lat and lng are required', 400));
  }

  // Component 1 (existing, unchanged formula): SOS density + time-of-day
  const alerts = await SOSAlert.find({}, 'lat lng createdAt');
  const nearby = alerts.filter((a) => distanceMeters(lat, lng, a.lat, a.lng) <= radiusMeters);
  const nightAlertCount = nearby.filter((a) => isNightHour(new Date(a.createdAt))).length;
  const dayAlertCount = nearby.length - nightAlertCount;
  const isNight = isNightHour(new Date());
  const sosTimeScore = Math.min(nightAlertCount * 20, 60) + (isNight ? 25 : 0);

  // Component 2: crime-incident area score (same bounding-box prefilter +
  // exact distance filter pattern as crimeController.js#getNearby)
  const boxDeg = radiusMeters / 111000 + 0.01;
  const candidates = await CrimeIncident.find({
    lat: { $gte: lat - boxDeg, $lte: lat + boxDeg },
    lng: { $gte: lng - boxDeg, $lte: lng + boxDeg },
    status: { $ne: 'false_report' },
  });
  const nearbyIncidents = candidates.filter((i) => distanceMeters(lat, lng, i.lat, i.lng) <= radiusMeters);
  const crimeAreaScore = computeAreaRiskScore(
    nearbyIncidents.map((i) => ({ riskScore: i.riskScore, lastReportedAt: i.lastReportedAt }))
  );

  // Component 3: distance to nearest police jurisdiction boundary
  const nearestBoundary = await findNearestBoundary(lat, lng).catch(() => null); // never let this block the score
  const boundaryContribution = boundaryDistanceContribution(nearestBoundary?.distanceMeters);

  const riskScore = Math.min(
    100,
    Math.round(0.5 * sosTimeScore + 0.5 * crimeAreaScore) + boundaryContribution
  );
  const riskTier = getRiskLevel(riskScore); // adopts crimeRisk.js's very_high/high/medium/low, red/orange/yellow/green

  res.status(200).json({
    riskScore,
    riskLevel: riskTier.level,
    riskColor: riskTier.color,
    isNight,
    radiusMeters,
    alertsConsidered: { night: nightAlertCount, day: dayAlertCount },
    crimeIncidentsConsidered: nearbyIncidents.length,
    nearestPoliceBoundary: nearestBoundary
      ? {
          id: nearestBoundary.boundary._id,
          name: nearestBoundary.boundary.name,
          distanceMeters: Math.round(nearestBoundary.distanceMeters),
        }
      : null,
    components: { sosTimeScore, crimeAreaScore, boundaryContribution },
  });
});

// GET /api/safety-intel/zones
const getRiskZones = catchAsync(async (req, res) => {
  const alerts = await SOSAlert.find({}, 'lat lng createdAt').sort({ createdAt: -1 }).limit(200);

  const zones = alerts.map((a) => ({
    id: a._id,
    lat: a.lat,
    lng: a.lng,
    isNight: isNightHour(new Date(a.createdAt)),
  }));

  res.status(200).json(zones);
});

module.exports = { getAreaRisk, getRiskZones };
