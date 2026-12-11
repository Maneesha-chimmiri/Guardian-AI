// One-time bootstrap for the first admin account. There is no public signup
// path for role:'admin' (by design - see authController.js#signup), so this
// CLI script is the only way to create one.
//
// Usage: node scripts/createAdmin.js "Full Name" admin@example.com SomeP@ssword
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

const [name, email, password] = process.argv.slice(2);

if (!name || !email || !password) {
  console.error('Usage: node scripts/createAdmin.js "Full Name" admin@example.com SomeP@ssword');
  process.exit(1);
}

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      console.error(`A user with email ${email} already exists (role: ${existing.role}).`);
      process.exit(1);
    }

    const admin = await User.create({ name, email, password, role: 'admin' });
    console.log(`Admin account created: ${admin.email} (id: ${admin._id})`);
    process.exit(0);
  })
  .catch((err) => {
    console.error('Failed to create admin account:', err.message);
    process.exit(1);
  });
