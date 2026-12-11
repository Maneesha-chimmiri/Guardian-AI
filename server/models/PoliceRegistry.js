const mongoose = require('mongoose');

// Stand-in for a real Government Police Officer Database (none exists to
// integrate with). server/services/policeRegistryAdapter.js is the only
// place that queries this - swapping in a real government API later means
// editing that one file, not any of its callers.
const policeRegistrySchema = new mongoose.Schema(
  {
    policeId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true },
    rank: { type: String, required: true },
    station: { type: String, required: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PoliceRegistry', policeRegistrySchema);
