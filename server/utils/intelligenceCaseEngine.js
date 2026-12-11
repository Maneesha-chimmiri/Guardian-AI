// Pure helpers for the Criminal Intelligence case workflow - no DB writes
// except generateCaseId's own read (a count, not a mutation).
const IntelligenceCase = require('../models/IntelligenceCase');

const DEFAULT_PRIORITY = {
  terrorism_related: 'critical',
  human_trafficking: 'critical',
  illegal_weapons: 'high',
  robbery: 'high',
  assault: 'high',
  missing_person_info: 'high',
  drug_activity: 'medium',
  suspicious_person: 'medium',
  theft: 'medium',
  illegal_activities: 'medium',
  other: 'low',
};

const priorityForIncidentType = (incidentType) => DEFAULT_PRIORITY[incidentType] || 'medium';

// "CI-2026-0001", sequential per calendar year. A count-then-create race
// under heavy concurrency could in theory produce a duplicate suffix - the
// caseId's unique index turns that into a 409 on the rare collision rather
// than silently duplicating, which is an acceptable tradeoff at this scale.
const generateCaseId = async () => {
  const year = new Date().getFullYear();
  const count = await IntelligenceCase.countDocuments({ caseId: new RegExp(`^CI-${year}-`) });
  const seq = String(count + 1).padStart(4, '0');
  return `CI-${year}-${seq}`;
};

// Legal forward transitions for PATCH /:id/status. 'rejected' is reachable
// from any non-terminal state and is handled separately by the reject
// endpoint, not through this map.
const STATUS_FLOW = {
  new: ['under_review'],
  under_review: ['citizen_verified'],
  citizen_verified: ['investigation_started'],
  investigation_started: ['action_taken'],
  action_taken: ['resolved'],
};

const TERMINAL_STATUSES = ['resolved', 'rejected'];

const canTransition = (from, to) => (STATUS_FLOW[from] || []).includes(to);

const isLocked = (caseDoc) => TERMINAL_STATUSES.includes(caseDoc.status);

const pushTimeline = (caseDoc, status, officerId, notes) => {
  caseDoc.timeline.push({ status, at: new Date(), officer: officerId || undefined, notes: notes || undefined });
};

module.exports = {
  DEFAULT_PRIORITY,
  priorityForIncidentType,
  generateCaseId,
  STATUS_FLOW,
  canTransition,
  isLocked,
  pushTimeline,
};
