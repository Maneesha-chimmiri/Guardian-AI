const User = require('../models/User');
const PoliceVerification = require('../models/PoliceVerification');
const { signToken } = require('../config/jwt');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { isDisposableEmail } = require('../utils/disposableEmailDomains');
const LoginEvent = require('../models/LoginEvent');
const DeviceProfile = require('../models/DeviceProfile');
const { recordDeviceSighting } = require('../utils/deviceIntelligence');

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

// Static for now (Step 6/Feature 6 asks for permissions in the token without
// defining a granular per-officer permission system) - every approved
// officer gets the same baseline set.
const DEFAULT_POLICE_PERMISSIONS = ['view_dashboard', 'resolve_sos', 'manage_incidents'];

const toPublicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  sosPhrase: user.sosPhrase,
  lastLoginAt: user.lastLoginAt,
  policeId: user.policeId,
});

// POST /api/auth/signup
const signup = catchAsync(async (req, res, next) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return next(new AppError('name, email and password are required', 400));
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return next(new AppError('Email already in use', 409));
  }

  // Public signup can ONLY ever create citizen accounts. Police access is
  // granted exclusively via POST /api/auth/signup/police below + admin
  // approval - never here.
  const user = await User.create({
    name,
    email,
    password,
    role: 'citizen',
    isDisposableEmail: isDisposableEmail(email),
  });

  const token = signToken({ id: user._id, role: user.role });

  res.status(201).json({ token, user: toPublicUser(user) });
});

// POST /api/auth/signup/police - simplified, no government-database match,
// no face verification, no admin approval gate: role:'police' is granted
// instantly, exactly like citizen signup. The only gate left is policeId
// uniqueness (enforced by User.policeId's sparse unique index) - a given ID
// can be used to register exactly once, ever.
const signupPolice = catchAsync(async (req, res, next) => {
  const { name, email, password, policeId } = req.body;

  if (!name || !email || !password || !policeId) {
    return next(new AppError('name, email, password and policeId are required', 400));
  }

  const existingEmail = await User.findOne({ email: email.toLowerCase() });
  if (existingEmail) {
    return next(new AppError('Email already in use', 409));
  }

  const existingPoliceId = await User.findOne({ policeId });
  if (existingPoliceId) {
    return next(new AppError('This Police ID has already been used to register an account', 409));
  }

  const user = await User.create({
    name,
    email,
    password,
    role: 'police',
    policeId,
    isDisposableEmail: isDisposableEmail(email),
  });

  const token = signToken(
    { id: user._id, role: user.role, permissions: DEFAULT_POLICE_PERMISSIONS },
    { expiresIn: process.env.JWT_POLICE_EXPIRES_IN || '12h' }
  );

  res.status(201).json({ token, user: toPublicUser(user) });
});

// POST /api/auth/login
const login = catchAsync(async (req, res, next) => {
  const { email, password, role } = req.body;

  if (!email || !password) {
    return next(new AppError('email and password are required', 400));
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    // Genuine credential-guess against an unknown account - real signal for
    // per-IP credential-stuffing detection (utils/cyberIntelController.js).
    await LoginEvent.create({ email: email.toLowerCase(), ip: req.ip, success: false, deviceId: req.headers['x-device-id'] });
    return next(new AppError('Invalid email or password', 401));
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    // Re-attempts against an already-locked account add no new signal beyond
    // what caused the lock in the first place - deliberately not logged here.
    const minutesLeft = Math.ceil((user.lockedUntil - new Date()) / 60000);
    return next(new AppError(`Too many failed login attempts. Try again in ${minutesLeft} minute(s).`, 423));
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      user.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
    }
    await user.save();
    await LoginEvent.create({
      email: user.email,
      userId: user._id,
      ip: req.ip,
      success: false,
      deviceId: req.headers['x-device-id'],
    });
    return next(new AppError('Invalid email or password', 401));
  }

  if (role && role !== user.role) {
    // A citizen trying the police login who has an in-flight verification
    // gets a status-specific message instead of the generic mismatch below.
    if (role === 'police' && user.role === 'citizen') {
      const verification = await PoliceVerification.findOne({ officerId: user.id }).sort({ createdAt: -1 });
      if (verification?.adminApproval === 'pending') {
        return next(new AppError('Your account is awaiting admin approval.', 403));
      }
      if (verification?.adminApproval === 'rejected') {
        return next(
          new AppError(
            `Your police verification was rejected.${verification.adminNote ? ` Reason: ${verification.adminNote}` : ''}`,
            403
          )
        );
      }
    }
    return next(
      new AppError(`This account is registered as ${user.role}. Please use the ${user.role} login.`, 403)
    );
  }

  user.failedLoginAttempts = 0;
  user.lockedUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();

  // Account-takeover signal: a login from a device fingerprint never before
  // associated with this account. Purely informational (surfaced in the
  // cyber-intelligence panel) - never blocks the login. recordDeviceSighting
  // is otherwise only called from report-submission flows; this is its first
  // login-time call site.
  const loginDeviceId = req.headers['x-device-id'];
  let newDeviceForAccount = false;
  if (loginDeviceId) {
    const existingDevice = await DeviceProfile.findOne({ deviceId: loginDeviceId });
    newDeviceForAccount =
      !existingDevice || !existingDevice.userIds.some((id) => id.toString() === user._id.toString());
    await recordDeviceSighting({
      deviceId: loginDeviceId,
      userId: user._id,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }
  await LoginEvent.create({
    email: user.email,
    userId: user._id,
    ip: req.ip,
    success: true,
    deviceId: loginDeviceId,
    newDeviceForAccount,
  });

  const tokenPayload = { id: user._id, role: user.role };
  const tokenOptions = {};

  if (user.role === 'police') {
    // role only ever becomes 'police' via admin approval (see
    // policeVerificationController.js#approve), so an approved record is
    // guaranteed to exist here - this just enriches the token, it's not a
    // security gate.
    const verification = await PoliceVerification.findOne({ officerId: user.id, adminApproval: 'approved' }).sort({
      createdAt: -1,
    });
    tokenPayload.station = verification?.station;
    tokenPayload.rank = verification?.rank;
    tokenPayload.permissions = DEFAULT_POLICE_PERMISSIONS;
    tokenOptions.expiresIn = process.env.JWT_POLICE_EXPIRES_IN || '12h';
  }

  const token = signToken(tokenPayload, tokenOptions);

  res.status(200).json({ token, user: toPublicUser(user) });
});

// GET /api/auth/me
const getMe = catchAsync(async (req, res) => {
  res.status(200).json({ user: toPublicUser(req.user) });
});

// PATCH /api/auth/me
const updateMe = catchAsync(async (req, res, next) => {
  const { sosPhrase } = req.body;

  if (sosPhrase !== undefined) {
    if (!sosPhrase.trim()) {
      return next(new AppError('sosPhrase cannot be empty', 400));
    }
    req.user.sosPhrase = sosPhrase.trim();
  }

  await req.user.save();
  res.status(200).json({ user: toPublicUser(req.user) });
});

module.exports = { signup, signupPolice, login, getMe, updateMe };
