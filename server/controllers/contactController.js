const EmergencyContact = require('../models/EmergencyContact');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// E.164 format (e.g. +919876543210) - required for Twilio to actually deliver
// the SOS text to this number.
const E164 = /^\+[1-9]\d{6,14}$/;

// GET /api/contacts
const listContacts = catchAsync(async (req, res) => {
  const contacts = await EmergencyContact.find({ user: req.user.id }).sort({
    createdAt: -1,
  });
  res.status(200).json(contacts);
});

// POST /api/contacts
const createContact = catchAsync(async (req, res, next) => {
  const { name, phone, relation } = req.body;

  if (!name || !phone) {
    return next(new AppError('name and phone are required', 400));
  }

  // Users naturally type numbers with spaces/dashes (e.g. "+91 98765 43210") -
  // strip that formatting before validating/storing so those still work.
  const normalizedPhone = phone.replace(/[\s-]/g, '');

  if (!E164.test(normalizedPhone)) {
    return next(
      new AppError(
        'Phone must be in international format, e.g. +919876543210 (include the country code)',
        400
      )
    );
  }

  const contact = await EmergencyContact.create({
    user: req.user.id,
    name,
    phone: normalizedPhone,
    relation,
  });

  res.status(201).json(contact);
});

// DELETE /api/contacts/:id
const deleteContact = catchAsync(async (req, res, next) => {
  const contact = await EmergencyContact.findOne({
    _id: req.params.id,
    user: req.user.id,
  });

  if (!contact) {
    return next(new AppError('Contact not found', 404));
  }

  await contact.deleteOne();

  res.status(200).json({ success: true });
});

module.exports = { listContacts, createContact, deleteContact };
