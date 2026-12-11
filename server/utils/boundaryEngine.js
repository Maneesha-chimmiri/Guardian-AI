// Police jurisdiction boundary lookups. Does the Mongo query directly
// (rather than staying "pure" like crimeRisk.js) because every caller here
// needs the identical "fetch boundaries, filter by distance" lookup against
// the same collection - there's no data-transformation step worth keeping
// separate, mirroring the inline style safetyIntelController.js already
// uses for its own single-purpose queries.
const PoliceBoundary = require('../models/PoliceBoundary');
const { distanceMeters } = require('./geo');

// Null if the point isn't inside any boundary. If boundaries overlap, the
// smallest-radius one wins (most specific jurisdiction).
const findBoundaryForLocation = async (lat, lng) => {
  if (lat == null || lng == null) return null;
  const boundaries = await PoliceBoundary.find();
  const containing = boundaries.filter(
    (b) => distanceMeters(lat, lng, b.centerLat, b.centerLng) <= b.radiusKm * 1000
  );
  if (!containing.length) return null;
  return containing.sort((a, b) => a.radiusKm - b.radiusKm)[0];
};

// Used when a point is outside every boundary (so police can still forward
// the alert to the geographically closest station) and by the Night Safety
// score's boundary-distance factor. Returns { boundary, distanceMeters }.
const findNearestBoundary = async (lat, lng) => {
  if (lat == null || lng == null) return null;
  const boundaries = await PoliceBoundary.find();
  let nearest = null;
  let nearestDistance = Infinity;
  boundaries.forEach((b) => {
    const distance = distanceMeters(lat, lng, b.centerLat, b.centerLng);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = b;
    }
  });
  return nearest ? { boundary: nearest, distanceMeters: nearestDistance } : null;
};

module.exports = { findBoundaryForLocation, findNearestBoundary };
