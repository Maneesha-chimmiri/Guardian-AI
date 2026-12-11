// Best-effort Tor exit-node flagging. The Tor Project publishes a public
// bulk exit-node IP list; this fetches it periodically, caches the set in
// memory, and exposes a synchronous isTorExitNode(ip). Fails silent: a
// failed fetch just leaves the set as-is (empty on first boot) - never
// throws, never blocks - matching the "intelligence gathering never blocks
// the real feature" philosophy already used by sms.js/deviceIntelligence.js.
// This is NOT general VPN/proxy detection - that needs a paid IP-intelligence
// API this project doesn't have (see deviceIntelligence.js's header comment).
const axios = require('axios');

const TOR_EXIT_LIST_URL = 'https://check.torproject.org/torbulkexitlist';
const REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

let torExitIps = new Set();
let refreshTimer = null;

const refreshTorExitList = async () => {
  try {
    const { data } = await axios.get(TOR_EXIT_LIST_URL, { timeout: 10000 });
    const ips = String(data)
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (ips.length) torExitIps = new Set(ips);
  } catch (err) {
    console.warn('[torExitList] Refresh failed, keeping previous/empty set:', err.message);
  }
};

// Lazy-init on first real use rather than unconditionally at server startup,
// so an instance that never sees a report/login submission never makes this
// outbound call. Idempotent - only the first call schedules the interval.
const ensureRefreshLoopStarted = () => {
  if (refreshTimer) return;
  refreshTimer = setInterval(refreshTorExitList, REFRESH_INTERVAL_MS);
  refreshTimer.unref?.();
  refreshTorExitList(); // kick off immediately rather than waiting 6h for first data
};

// Synchronous Set.has() against the in-memory cache - no network call on the
// request path; only the background refresh above touches the network.
const isTorExitNode = (ip) => {
  ensureRefreshLoopStarted();
  return Boolean(ip) && torExitIps.has(ip);
};

module.exports = { isTorExitNode, refreshTorExitList, TOR_EXIT_LIST_URL };
