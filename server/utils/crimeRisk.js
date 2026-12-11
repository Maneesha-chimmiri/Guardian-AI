// Risk-scoring helpers for the Crime Intelligence module. Pure functions,
// no DB access - callers (crimeMatcher.js, crimeController.js) feed in
// plain data and get numbers/labels back.

const SEVERITY_WEIGHT = { low: 1, medium: 2, high: 3, critical: 4 };

// Recency matters more than raw age - an incident's contribution to area
// risk halves every 14 days so old, unresolved reports fade out gracefully
// instead of permanently inflating a neighborhood's score.
const RECENCY_HALF_LIFE_DAYS = 14;

const daysAgo = (date) => (Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24);

const recencyDecay = (date) => Math.pow(0.5, daysAgo(date) / RECENCY_HALF_LIFE_DAYS);

// 0-100 score for a single incident: severity is the base signal, corroborating
// witness reports (capped at 10) add confidence, and a small recency boost
// keeps very recent incidents visible even at low severity.
const computeIncidentRiskScore = (incident) => {
  const severityWeight = SEVERITY_WEIGHT[incident.severity] || SEVERITY_WEIGHT.medium;
  const recencyBoost = Math.round(15 * recencyDecay(incident.lastReportedAt || incident.updatedAt || incident.createdAt || Date.now()));
  const reportBoost = Math.min(incident.reportCount || 1, 10) * 5;
  return Math.min(100, 20 * severityWeight + reportBoost + recencyBoost);
};

// Ordered highest-first so getRiskLevel can return the first bucket a score qualifies for.
const RISK_LEVELS = [
  { level: 'very_high', label: 'Very High Risk', color: 'red', min: 75 },
  { level: 'high', label: 'High Risk', color: 'orange', min: 50 },
  { level: 'medium', label: 'Medium Risk', color: 'yellow', min: 25 },
  { level: 'low', label: 'Low Risk', color: 'green', min: 0 },
];

const getRiskLevel = (score) => RISK_LEVELS.find((tier) => score >= tier.min);

// Aggregates nearby incident/signal points into a single 0-100 area score.
// Each point needs { riskScore, lastReportedAt }. Density (more distinct
// nearby points) modestly amplifies the average instead of just averaging
// it away, since "5 recent incidents" is meaningfully riskier than "1".
const computeAreaRiskScore = (points) => {
  if (!points.length) return 0;
  const weighted = points.reduce((sum, p) => sum + p.riskScore * recencyDecay(p.lastReportedAt), 0);
  const avg = weighted / points.length;
  const densityFactor = Math.min(1.5, 1 + points.length / 10);
  return Math.min(100, Math.round(avg * densityFactor));
};

// Confidence shown to police (e.g. "98%") for a merged incident: driven by
// how semantically similar the corroborating reports were, with a small
// bonus per extra witness. A single, unconfirmed report gets a modest
// baseline rather than 0% or 100%.
const computeConfidence = (incident, reports = []) => {
  const scored = reports.filter((r) => typeof r.similarityScore === 'number');
  if (!scored.length) {
    return incident.reportCount > 1 ? 90 : 60;
  }
  const avgSimilarity = scored.reduce((sum, r) => sum + r.similarityScore, 0) / scored.length;
  const witnessBonus = Math.min(incident.reportCount - 1, 5) * 2;
  return Math.round(Math.min(99, avgSimilarity * 100 + witnessBonus));
};

// Read-only mapping of existing SOSAlert/MissingPersonReport docs into the
// same "risk point" shape as CrimeIncident, so heatmap/statistics can treat
// them as contributing signals without touching those models at all.
const sosSignalToPoint = (alert) => ({
  crimeType: 'sos_emergency',
  severity: 'high',
  lat: alert.lat,
  lng: alert.lng,
  riskScore: computeIncidentRiskScore({ severity: 'high', reportCount: 1, lastReportedAt: alert.createdAt }),
  lastReportedAt: alert.createdAt,
  source: 'sos',
  sourceId: alert._id,
});

const missingPersonSignalToPoint = (report) => ({
  crimeType: 'missing_person',
  severity: 'medium',
  lat: report.lastSeenLocation?.lat,
  lng: report.lastSeenLocation?.lng,
  riskScore: computeIncidentRiskScore({ severity: 'medium', reportCount: 1, lastReportedAt: report.createdAt }),
  lastReportedAt: report.createdAt,
  source: 'missing_person',
  sourceId: report._id,
});

module.exports = {
  SEVERITY_WEIGHT,
  RISK_LEVELS,
  computeIncidentRiskScore,
  computeAreaRiskScore,
  computeConfidence,
  getRiskLevel,
  recencyDecay,
  sosSignalToPoint,
  missingPersonSignalToPoint,
};
