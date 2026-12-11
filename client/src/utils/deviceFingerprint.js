// Lightweight, dependency-free device fingerprint (Feature 7). Combines a
// persisted random ID with a hash of stable browser/screen properties -
// enough to catch "same browser used for multiple accounts" without pulling
// in a third-party fingerprinting library.
const STORAGE_KEY = "guardianai_device_id";

function hashString(input) {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

export function getDeviceId() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) return stored;

  const seed = [
    navigator.userAgent,
    navigator.language,
    screen.width,
    screen.height,
    screen.colorDepth,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    Math.random().toString(36),
  ].join("|");

  const deviceId = `${hashString(seed)}-${Date.now().toString(36)}`;
  localStorage.setItem(STORAGE_KEY, deviceId);
  return deviceId;
}
