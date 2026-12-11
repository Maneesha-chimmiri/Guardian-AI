const mongoose = require('mongoose');

// Circle-only jurisdiction boundary for a police station's coverage area -
// deliberately no polygon/administrative-boundary shapes, mirroring the
// exact circle-zone pattern Ward.js#safeZone already established for
// guardian-tracked wards. Point-in-boundary containment is a plain distance
// check (utils/boundaryEngine.js), not real GIS geometry.
const policeBoundarySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    policeStationName: { type: String, required: true, trim: true },
    district: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    centerLat: { type: Number, required: true },
    centerLng: { type: Number, required: true },
    radiusKm: { type: Number, required: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PoliceBoundary', policeBoundarySchema);
