// Shared SOS location helper. Tries a fresh GPS fix first; if that fails
// (permission denied, timeout, unsupported) it falls back to the most recent
// valid position cached in localStorage and labels it "last_known" so police
// and emergency contacts know it may be stale.
const CACHE_KEY = "guardian_last_location";

export function cacheLocation(lat, lng) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ lat, lng, at: new Date().toISOString() }));
  } catch {
    /* storage unavailable - ignore */
  }
}

function readCachedLocation() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY));
    if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng)) return c;
  } catch {
    /* corrupt cache - ignore */
  }
  return null;
}

// Resolves { lat, lng, locationSource: 'current'|'last_known', locationCapturedAt }
// or null when there is neither a fresh nor a cached position.
export function getSOSLocation({ timeout = 8000 } = {}) {
  const fresh = new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        cacheLocation(lat, lng);
        resolve({ lat, lng, locationSource: "current", locationCapturedAt: new Date().toISOString() });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 0 }
    );
  });

  return fresh.then((loc) => {
    if (loc) return loc;
    const cached = readCachedLocation();
    return cached
      ? { lat: cached.lat, lng: cached.lng, locationSource: "last_known", locationCapturedAt: cached.at }
      : null;
  });
}
