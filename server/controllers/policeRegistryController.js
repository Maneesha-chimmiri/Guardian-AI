const PoliceRegistry = require('../models/PoliceRegistry');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// Minimal admin-only CRUD for seeding/managing the mock "Government Police
// Database" (see utils/policeRegistryAdapter.js) - not central to the
// feature, just enough to avoid hand-editing Mongo during a demo.

// POST /api/police-registry (admin only)
const createEntry = catchAsync(async (req, res, next) => {
  const { policeId, name, rank, station } = req.body;
  if (!policeId || !name || !rank || !station) {
    return next(new AppError('policeId, name, rank and station are required', 400));
  }

  const entry = await PoliceRegistry.create({ policeId, name, rank, station });
  res.status(201).json(entry);
});

// GET /api/police-registry (admin only)
const listEntries = catchAsync(async (req, res) => {
  const entries = await PoliceRegistry.find().sort({ createdAt: -1 });
  res.status(200).json(entries);
});

module.exports = { createEntry, listEntries };
