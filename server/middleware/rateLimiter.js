// Hand-rolled sliding-window rate limiter - no new npm dependency, consistent
// with this codebase's general preference for straightforward hand-rolled
// solutions over adding a package. In-memory (not Mongo, unlike LoginEvent)
// because this is a pure ephemeral throttle, not a persisted security signal
// - it must be checked on every request with zero DB round-trip latency, and
// losing the window on a restart/redeploy is an acceptable, minor tradeoff.
const buckets = new Map(); // ip -> timestamps[]

setInterval(() => {
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const [ip, timestamps] of buckets.entries()) {
    const kept = timestamps.filter((t) => t > cutoff);
    if (kept.length) buckets.set(ip, kept);
    else buckets.delete(ip);
  }
}, 5 * 60 * 1000).unref();

// Blocks with 429 rather than just logging - none of the routes this is
// applied to (login/signup/OTP-request) are on the emergency/SOS path, so
// hard-blocking here is safe and is the stronger protection.
const rateLimiter =
  ({ windowMs, max, message = 'Too many requests, please try again later.' }) =>
  (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const recent = (buckets.get(key) || []).filter((t) => t > now - windowMs);
    recent.push(now);
    buckets.set(key, recent);

    if (recent.length > max) {
      console.warn(`[rateLimiter] ${key} exceeded ${max}/${windowMs}ms on ${req.method} ${req.originalUrl}`);
      return res.status(429).json({ message });
    }
    next();
  };

module.exports = { rateLimiter };
