const EmergencyContact = require('../models/EmergencyContact');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// E.164 format (e.g. +919876543210) - required for Twilio to actually deliver
// the SOS text to this number.
const E164 = /^\+[1-9]\d{6,14}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// GET /api/contacts
const listContacts = catchAsync(async (req, res) => {
  const contacts = await EmergencyContact.find({ user: req.user.id }).sort({
    createdAt: -1,
  });
  res.status(200).json(contacts);
});

// POST /api/contacts
const createContact = catchAsync(async (req, res, next) => {
  const { name, phone, email, relation } = req.body;

  if (!name || !email) {
    return next(new AppError('name and email are required', 400));
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  if (!EMAIL.test(normalizedEmail)) {
    return next(new AppError('Please enter a valid email address', 400));
  }

  // Phone is optional now (email is the primary channel). If given, strip
  // spaces/dashes and require international format so SMS can still work.
  let normalizedPhone;
  if (phone && phone.trim()) {
    normalizedPhone = phone.replace(/[\s-]/g, '');
    if (!E164.test(normalizedPhone)) {
      return next(
        new AppError(
          'Phone must be in international format, e.g. +919876543210 (include the country code)',
          400
        )
      );
    }
  }

  const contact = await EmergencyContact.create({
    user: req.user.id,
    name,
    email: normalizedEmail,
    phone: normalizedPhone,
    relation,
  });

  res.status(201).json(contact);
});

// PATCH /api/contacts/:id - owner only; only the fields sent are changed.
const updateContact = catchAsync(async (req, res, next) => {
  const contact = await EmergencyContact.findOne({ _id: req.params.id, user: req.user.id });
  if (!contact) {
    return next(new AppError('Contact not found', 404));
  }

  const { name, email, phone, relation } = req.body;

  if (name !== undefined) {
    if (!String(name).trim()) return next(new AppError('name cannot be empty', 400));
    contact.name = name;
  }
  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (!EMAIL.test(normalizedEmail)) {
      return next(new AppError('Please enter a valid email address', 400));
    }
    contact.email = normalizedEmail;
  }
  if (phone !== undefined) {
    const normalizedPhone = String(phone).replace(/[\s-]/g, '');
    if (normalizedPhone && !E164.test(normalizedPhone)) {
      return next(new AppError('Phone must be in international format, e.g. +919876543210', 400));
    }
    contact.phone = normalizedPhone || undefined;
  }
  if (relation !== undefined) contact.relation = relation;

  await contact.save();
  res.status(200).json(contact);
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

module.exports = { listContacts, createContact, updateContact, deleteContact };
