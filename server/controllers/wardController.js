const Ward = require('../models/Ward');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { distanceMeters } = require('../utils/geo');

// Three-tier read on how far the ward is from the center of their safe zone:
//   safe     - inside the radius the guardian set
//   moderate - up to 2x that radius (drifting, not yet alarming)
//   danger   - beyond 2x the radius
// Returns null when there's no zone and/or no location yet to compare.
const getZoneStatus = (ward) => {
  const { safeZone, lastLocation } = ward;
  if (!safeZone?.lat || !safeZone?.lng || !safeZone?.radiusMeters) return null;
  if (!lastLocation?.lat || !lastLocation?.lng) return null;
  const distance = distanceMeters(safeZone.lat, safeZone.lng, lastLocation.lat, lastLocation.lng);
  if (distance <= safeZone.radiusMeters) return 'safe';
  if (distance <= safeZone.radiusMeters * 2) return 'moderate';
  return 'danger';
};

const toWardPayload = (ward) => ({
  _id: ward._id,
  name: ward.name,
  age: ward.age,
  relation: ward.relation,
  photo: ward.photo,
  safeZone: ward.safeZone,
  lastLocation: ward.lastLocation,
  zoneStatus: getZoneStatus(ward),
  createdAt: ward.createdAt,
});

// POST /api/wards
const createWard = catchAsync(async (req, res, next) => {
  const { name, age, relation, photo } = req.body;

  if (!name) {
    return next(new AppError('name is required', 400));
  }

  const ward = await Ward.create({
    guardian: req.user.id,
    name,
    age,
    relation,
    photo,
  });

  res.status(201).json(toWardPayload(ward));
});

// GET /api/wards
const getWards = catchAsync(async (req, res) => {
  const wards = await Ward.find({ guardian: req.user.id }).sort({ createdAt: -1 });
  res.status(200).json(wards.map(toWardPayload));
});

// PATCH /api/wards/:id/safe-zone
const setSafeZone = catchAsync(async (req, res, next) => {
  const { lat, lng, radiusMeters } = req.body;

  if (lat === undefined || lng === undefined || !radiusMeters) {
    return next(new AppError('lat, lng and radiusMeters are required', 400));
  }

  const ward = await Ward.findOne({ _id: req.params.id, guardian: req.user.id });
  if (!ward) {
    return next(new AppError('Ward not found', 404));
  }

  ward.safeZone = { lat, lng, radiusMeters };
  await ward.save();

  res.status(200).json(toWardPayload(ward));
});

// PATCH /api/wards/:id/location
const updateLocation = catchAsync(async (req, res, next) => {
  const { lat, lng } = req.body;

  if (lat === undefined || lng === undefined) {
    return next(new AppError('lat and lng are required', 400));
  }

  const ward = await Ward.findOne({ _id: req.params.id, guardian: req.user.id });
  if (!ward) {
    return next(new AppError('Ward not found', 404));
  }

  const wasStatus = getZoneStatus(ward);
  ward.lastLocation = { lat, lng, updatedAt: new Date() };
  await ward.save();
  const newStatus = getZoneStatus(ward);

  if (newStatus === 'danger' && wasStatus !== 'danger') {
    const io = req.app.get('io');
    if (io) {
      io.to(`user:${req.user.id}`).emit('ward:zoneAlert', {
        wardId: ward._id,
        name: ward.name,
        lat,
        lng,
      });
    }
  }

  res.status(200).json(toWardPayload(ward));
});

// DELETE /api/wards/:id
const deleteWard = catchAsync(async (req, res, next) => {
  const ward = await Ward.findOneAndDelete({ _id: req.params.id, guardian: req.user.id });
  if (!ward) {
    return next(new AppError('Ward not found', 404));
  }
  res.status(204).send();
});

module.exports = { createWard, getWards, setSafeZone, updateLocation, deleteWard };
