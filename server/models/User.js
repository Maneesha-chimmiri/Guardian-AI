const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ['citizen', 'police', 'admin'],
      default: 'citizen',
    },
    phone: { type: String },
    sosPhrase: { type: String, default: 'help me', trim: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    lastLoginAt: { type: Date },
    isDisposableEmail: { type: Boolean, default: false },
    // Police-only. Sparse + unique so a given ID can only ever be used to
    // sign up once, ever - not just once while the account stays approved
    // (there's no approval step anymore - see authController.js#signupPolice).
    policeId: { type: String, unique: true, sparse: true, trim: true },
  },
  { timestamps: true }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

module.exports = mongoose.model('User', userSchema);
