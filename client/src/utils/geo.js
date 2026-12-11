// Haversine distance, matching server/utils/geo.js's formula/style but
// returning km (client-side callers only ever need km display values).
const EARTH_RADIUS_KM = 6371;

const toRad = (deg) => (deg * Math.PI) / 180;

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

// No routing engine is available client-side, so this is an order-of-magnitude
// estimate based on an assumed average urban travel speed, not a real ETA.
const ASSUMED_SPEED_KMH = 30;

export function estimateEtaMinutes(distanceKm) {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) return 1;
  return Math.max(1, Math.round((distanceKm / ASSUMED_SPEED_KMH) * 60));
}
