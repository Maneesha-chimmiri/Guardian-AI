const MissingPersonReport = require('../models/MissingPersonReport');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

const toReportPayload = (report) => ({
  _id: report._id,
  reportedBy: report.reportedBy && {
    _id: report.reportedBy._id,
    name: report.reportedBy.name,
  },
  name: report.name,
  age: report.age,
  photo: report.photo,
  description: report.description,
  lastSeenLocation: report.lastSeenLocation,
  lastSeenAt: report.lastSeenAt,
  status: report.status,
  foundAt: report.foundAt,
  createdAt: report.createdAt,
});

// POST /api/missing-persons
const createReport = catchAsync(async (req, res, next) => {
  if (req.user.role === 'police') {
    return next(new AppError('Police accounts cannot file missing person reports', 403));
  }

  const { name, age, photo, description, lastSeenLocation, lastSeenAt } = req.body;

  if (!name) {
    return next(new AppError('name is required', 400));
  }

  const report = await MissingPersonReport.create({
    reportedBy: req.user.id,
    name,
    age,
    photo,
    description,
    lastSeenLocation,
    lastSeenAt,
  });

  await report.populate('reportedBy', 'name');

  res.status(201).json(toReportPayload(report));
});

// GET /api/missing-persons?status=active|found
const getReports = catchAsync(async (req, res) => {
  const filter = {};
  if (req.query.status && ['active', 'found'].includes(req.query.status)) {
    filter.status = req.query.status;
  }

  const reports = await MissingPersonReport.find(filter)
    .populate('reportedBy', 'name')
    .sort({ createdAt: -1 });

  res.status(200).json(reports.map(toReportPayload));
});

// PATCH /api/missing-persons/:id/found
const markFound = catchAsync(async (req, res, next) => {
  const report = await MissingPersonReport.findById(req.params.id).populate('reportedBy', 'name');

  if (!report) {
    return next(new AppError('Report not found', 404));
  }

  const isOwner = report.reportedBy._id.toString() === req.user.id;
  const isPolice = req.user.role === 'police';
  if (!isOwner && !isPolice) {
    return next(new AppError('You do not have permission to update this report', 403));
  }

  report.status = 'found';
  report.foundAt = new Date();
  await report.save();

  res.status(200).json(toReportPayload(report));
});

module.exports = { createReport, getReports, markFound };
