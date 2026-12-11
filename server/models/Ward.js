const mongoose = require('mongoose');

const wardSchema = new mongoose.Schema(
  {
    guardian: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    age: { type: Number },
    relation: { type: String },
    photo: { type: String },
    safeZone: {
      lat: { type: Number },
      lng: { type: Number },
      radiusMeters: { type: Number },
    },
    lastLocation: {
      lat: { type: Number },
      lng: { type: Number },
      updatedAt: { type: Date },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Ward', wardSchema);
