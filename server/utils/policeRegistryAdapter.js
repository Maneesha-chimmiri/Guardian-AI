// Stand-in for a real Government Police Officer Database lookup (Feature 2).
// This is the ONLY place that knows how officer records are verified today -
// swapping to a real government API later means editing this file alone;
// policeVerificationController.js never needs to change.
const PoliceRegistry = require('../models/PoliceRegistry');

const normalize = (value) => (value || '').trim().toLowerCase();

// Checks { policeId, name, rank, station } against the registry. policeId is
// the hard gate (no record => no match at all); name/rank/station each
// contribute to a 0-100 confidence score so a registration with a valid ID
// but a slightly mismatched rank/station still surfaces its exact score to
// the admin review queue instead of a flat pass/fail.
const verifyOfficerRecord = async ({ policeId, name, rank, station }) => {
  const record = await PoliceRegistry.findOne({ policeId, active: true });
  if (!record) {
    return { matched: false, score: 0, source: 'local_registry' };
  }

  const fieldMatches = [
    normalize(name) === normalize(record.name),
    normalize(rank) === normalize(record.rank),
    normalize(station) === normalize(record.station),
  ];
  const score = Math.round((fieldMatches.filter(Boolean).length / fieldMatches.length) * 100);

  return { matched: score >= 70, score, source: 'local_registry' };
};

module.exports = { verifyOfficerRecord };
