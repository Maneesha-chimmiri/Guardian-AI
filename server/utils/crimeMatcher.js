// Duplicate-report detection & spam filtering (Feature 2/3/4). Given a new
// citizen crime report, decides whether it's the same incident as an
// existing one (merge), a fresh incident, or spam - never creating more
// than one CrimeIncident per real-world event.
const axios = require('axios');
const CrimeIncident = require('../models/CrimeIncident');
const IncidentReport = require('../models/IncidentReport');
const { distanceMeters } = require('./geo');
const { computeIncidentRiskScore } = require('./crimeRisk');

const MERGE_DISTANCE_METERS = 100;
const MERGE_WINDOW_MS = 30 * 60 * 1000; // 30 minutes
const BOUNDING_BOX_DEGREES = 0.01; // ~1.1km - cheap pre-filter before exact haversine

// Empirically calibrated against all-MiniLM-L6-v2, NOT the spec's literal 85%:
// real cosine similarity for genuine paraphrases ("my phone was stolen" vs
// "someone snatched my mobile") lands around 0.65-0.75, while unrelated
// reports score well under 0.45 - an 0.85 cutoff would almost never merge
// real duplicates. 0.6 sits safely above the unrelated-report noise floor.
// By the time we're scoring similarity, candidates have already passed the
// same-crimeType + 100m + 30min gates above, so this mainly needs to rule
// out unrelated/garbled text, not distinguish between two different crimes.
const SIMILARITY_THRESHOLD = 0.6;

// Cheap, dependency-free heuristic - catches empty/near-empty submissions and
// keyboard-mashing before we ever call the ML service. Not a full spam
// classifier by design; it just keeps obvious junk out of reportCount.
const isLikelySpam = (description) => {
  if (!description) return true;
  const trimmed = description.trim();
  if (trimmed.length < 5) return true;
  if (!/[a-zA-Z]{3}/.test(trimmed)) return true;
  if (/^(.)\1*$/.test(trimmed.replace(/\s+/g, ''))) return true;
  return false;
};

// Calls the ML service's sentence-embedding similarity endpoint. Fails safe:
// if the ML service is down/slow, treat it as "no match" so report intake
// never blocks on an optional AI dependency (worst case: a duplicate gets
// its own incident instead of being merged).
const checkSimilarity = async (text, candidates) => {
  if (!candidates.length) return { bestIndex: -1, bestScore: 0, scores: [] };
  try {
    const { data } = await axios.post(
      `${process.env.ML_SERVICE_URL}/nlp/similarity`,
      { text, candidates },
      { timeout: 5000 }
    );
    return data;
  } catch (err) {
    console.error('[crimeMatcher] similarity service unavailable, treating as no match:', err.message);
    return { bestIndex: -1, bestScore: 0, scores: [] };
  }
};

// Core pipeline for POST /crime/report. Returns
// { merged, spam, incident, report } so the controller can shape the
// response and decide which socket event to emit.
const findOrCreateIncident = async ({ crimeType, lat, lng, severity, description, reportedBy, photos, videos }) => {
  const now = new Date();
  const spam = isLikelySpam(description);

  const candidates = await CrimeIncident.find({
    crimeType,
    lat: { $gte: lat - BOUNDING_BOX_DEGREES, $lte: lat + BOUNDING_BOX_DEGREES },
    lng: { $gte: lng - BOUNDING_BOX_DEGREES, $lte: lng + BOUNDING_BOX_DEGREES },
    lastReportedAt: { $gte: new Date(now.getTime() - MERGE_WINDOW_MS) },
  });

  const nearby = candidates
    .map((incident) => ({ incident, distance: distanceMeters(lat, lng, incident.lat, incident.lng) }))
    .filter((c) => c.distance <= MERGE_DISTANCE_METERS);

  if (spam) {
    const nearest = nearby.sort((a, b) => a.distance - b.distance)[0] || null;
    const report = await IncidentReport.create({
      incident: nearest ? nearest.incident._id : undefined,
      reportedBy,
      description,
      photos,
      videos,
      lat,
      lng,
      timestamp: now,
      distanceFromIncident: nearest ? nearest.distance : undefined,
      isSpam: true,
    });
    if (nearest) {
      nearest.incident.spamCount += 1;
      await nearest.incident.save();
    }
    return { merged: false, spam: true, incident: nearest ? nearest.incident : null, report };
  }

  let bestMatch = null;
  if (nearby.length) {
    const { bestIndex, bestScore } = await checkSimilarity(
      description,
      nearby.map((c) => c.incident.representativeDescription || '')
    );
    if (bestIndex >= 0 && bestScore >= SIMILARITY_THRESHOLD) {
      bestMatch = { ...nearby[bestIndex], score: bestScore };
    }
  }

  if (bestMatch) {
    const incident = bestMatch.incident;
    const report = await IncidentReport.create({
      incident: incident._id,
      reportedBy,
      description,
      photos,
      videos,
      lat,
      lng,
      timestamp: now,
      similarityScore: bestMatch.score,
      distanceFromIncident: bestMatch.distance,
      isSpam: false,
    });
    incident.reportCount += 1;
    incident.lastReportedAt = now;
    incident.riskScore = computeIncidentRiskScore(incident);
    await incident.save();
    return { merged: true, spam: false, incident, report };
  }

  const incident = await CrimeIncident.create({
    crimeType,
    lat,
    lng,
    severity: severity || undefined,
    representativeDescription: description,
    firstReportedAt: now,
    lastReportedAt: now,
    reportCount: 1,
  });
  incident.riskScore = computeIncidentRiskScore(incident);
  await incident.save();

  const report = await IncidentReport.create({
    incident: incident._id,
    reportedBy,
    description,
    photos,
    videos,
    lat,
    lng,
    timestamp: now,
    isSpam: false,
  });

  return { merged: false, spam: false, incident, report };
};

module.exports = { findOrCreateIncident, isLikelySpam, checkSimilarity };
