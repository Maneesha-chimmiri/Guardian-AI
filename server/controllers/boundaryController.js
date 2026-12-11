const PoliceBoundary = require('../models/PoliceBoundary');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { findBoundaryForLocation, findNearestBoundary } = require('../utils/boundaryEngine');

const REQUIRED_FIELDS = ['name', 'policeStationName', 'district', 'state', 'centerLat', 'centerLng', 'radiusKm'];

const validateFields = (body) => REQUIRED_FIELDS.filter((f) => body[f] === undefined || body[f] === null || body[f] === '');

// GET /api/boundaries?district=&state=&filter=my|nearby|district|state (police/admin)
// The "my/nearby/district/state" filter tiers are pure query-shaping - there's
// no Senior Officer role gating any of them, per the confirmed scope: any
// police account can freely widen or narrow what it looks at.
const getBoundaries = catchAsync(async (req, res) => {
  const { district, state } = req.query;
  const query = {};
  if (district) query.district = district;
  if (state) query.state = state;

  const boundaries = await PoliceBoundary.find(query).sort({ name: 1 });
  res.status(200).json(boundaries);
});

// GET /api/boundaries/lookup?lat=&lng= (police/admin) - "which jurisdiction
// is this point in, and if none, what's the nearest station to forward to"
const lookupBoundary = catchAsync(async (req, res, next) => {
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    return next(new AppError('lat and lng are required', 400));
  }

  const boundary = await findBoundaryForLocation(lat, lng);
  const nearest = boundary ? null : await findNearestBoundary(lat, lng);

  res.status(200).json({
    withinJurisdiction: Boolean(boundary),
    boundary,
    nearest: nearest ? { boundary: nearest.boundary, distanceMeters: Math.round(nearest.distanceMeters) } : null,
  });
});

// GET /api/boundaries/:id (police/admin)
const getBoundaryById = catchAsync(async (req, res, next) => {
  const boundary = await PoliceBoundary.findById(req.params.id);
  if (!boundary) return next(new AppError('Boundary not found', 404));
  res.status(200).json(boundary);
});

// POST /api/boundaries (admin only)
const createBoundary = catchAsync(async (req, res, next) => {
  const missing = validateFields(req.body);
  if (missing.length) {
    return next(new AppError(`Missing required field(s): ${missing.join(', ')}`, 400));
  }

  const { name, policeStationName, district, state, centerLat, centerLng, radiusKm } = req.body;
  const boundary = await PoliceBoundary.create({
    name,
    policeStationName,
    district,
    state,
    centerLat,
    centerLng,
    radiusKm,
    createdBy: req.user.id,
  });

  res.status(201).json(boundary);
});

// PATCH /api/boundaries/:id (admin only)
const updateBoundary = catchAsync(async (req, res, next) => {
  const boundary = await PoliceBoundary.findById(req.params.id);
  if (!boundary) return next(new AppError('Boundary not found', 404));

  REQUIRED_FIELDS.forEach((field) => {
    if (req.body[field] !== undefined) boundary[field] = req.body[field];
  });
  await boundary.save();

  res.status(200).json(boundary);
});

// DELETE /api/boundaries/:id (admin only)
const deleteBoundary = catchAsync(async (req, res, next) => {
  const boundary = await PoliceBoundary.findByIdAndDelete(req.params.id);
  if (!boundary) return next(new AppError('Boundary not found', 404));
  res.status(204).send();
});

module.exports = {
  getBoundaries,
  lookupBoundary,
  getBoundaryById,
  createBoundary,
  updateBoundary,
  deleteBoundary,
};
