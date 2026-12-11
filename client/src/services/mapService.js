// Real nearby-places lookup via the Overpass API (OpenStreetMap's free query
// service - no API key, no cost). Queries actual hospital/police nodes within
// a radius of the user's location and sorts by real distance, so results
// match the real places OpenStreetMap's own map tiles already show.
//
// Multiple public mirrors are tried in sequence (not raced in parallel, to
// avoid tripling load on shared free infrastructure) because overpass-api.de
// alone is known to rate-limit/hang under load - previously a single hung
// request produced a false "no hospitals found" instead of falling back.
import { haversineDistanceKm, estimateEtaMinutes } from "../utils/geo";

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];
const MIRROR_TIMEOUT_MS = 12000;
const MAX_RESULTS = 8;
const CACHE_TTL_MS = 60000;

export class MapServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "MapServiceError";
    this.code = code; // "TIMEOUT" | "HTTP_ERROR" | "INVALID_COORDINATES"
  }
}

const cache = new Map(); // key -> { data, expiresAt }

function getCached(key) {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data;
  cache.delete(key);
  return null;
}

function setCached(key, data) {
  cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
}

function validateCoordinates(center) {
  if (
    !center ||
    !Number.isFinite(center.lat) ||
    !Number.isFinite(center.lng) ||
    center.lat < -90 ||
    center.lat > 90 ||
    center.lng < -180 ||
    center.lng > 180
  ) {
    throw new MapServiceError("INVALID_COORDINATES", "Invalid location coordinates.");
  }
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function buildAddress(tags = {}) {
  if (tags["addr:full"]) return tags["addr:full"];
  const line = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
  const parts = [line, tags["addr:suburb"], tags["addr:city"]].filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

function defaultNameFor(amenity) {
  return amenity === "hospital" ? "Hospital" : "Police Station";
}

async function queryOverpassOnce(url, query) {
  const res = await fetchWithTimeout(
    url,
    {
      method: "POST",
      body: `data=${encodeURIComponent(query)}`,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    },
    MIRROR_TIMEOUT_MS
  );

  if (!res.ok) throw new MapServiceError("HTTP_ERROR", `Overpass request failed: ${res.status}`);
  return res.json();
}

async function queryOverpassWithFallback(query) {
  let lastError;
  for (const mirror of OVERPASS_MIRRORS) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return await queryOverpassOnce(mirror, query);
    } catch (err) {
      lastError = err;
    }
  }
  throw new MapServiceError("TIMEOUT", lastError?.message || "Could not reach any map service.");
}

async function queryOverpass(amenity, center, radiusKm) {
  validateCoordinates(center);
  const radiusMeters = Math.round(radiusKm * 1000);
  const cacheKey = `${amenity}:${center.lat.toFixed(3)}:${center.lng.toFixed(3)}:${radiusKm}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const query = `[out:json][timeout:15];(node["amenity"="${amenity}"](around:${radiusMeters},${center.lat},${center.lng});way["amenity"="${amenity}"](around:${radiusMeters},${center.lat},${center.lng});relation["amenity"="${amenity}"](around:${radiusMeters},${center.lat},${center.lng}););out center ${MAX_RESULTS * 4};`;

  const data = await queryOverpassWithFallback(query);

  const results = data.elements
    .map((el) => {
      const lat = el.lat ?? el.center?.lat;
      const lng = el.lon ?? el.center?.lon;
      if (lat === undefined || lng === undefined) return null;
      const tags = el.tags || {};
      const distanceKm = Math.round(haversineDistanceKm(center.lat, center.lng, lat, lng) * 10) / 10;
      return {
        id: `${el.type}/${el.id}`,
        name: tags.name || defaultNameFor(amenity),
        lat,
        lng,
        address: buildAddress(tags),
        phone: tags.phone || tags["contact:phone"] || undefined,
        distanceKm,
        etaMinutes: estimateEtaMinutes(distanceKm),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, MAX_RESULTS);

  setCached(cacheKey, results);
  return results;
}

export function getNearbyHospitals(center, radiusKm = 5) {
  if (!center) return Promise.resolve([]);
  return queryOverpass("hospital", center, radiusKm);
}

export function getNearbyPoliceStations(center, radiusKm = 5) {
  if (!center) return Promise.resolve([]);
  return queryOverpass("police", center, radiusKm);
}
