import api from "./api";

export function createIntelligenceCase(data) {
  return api.post("/intelligence-cases", data).then((res) => res.data);
}

export function getMyIntelligenceCases() {
  return api.get("/intelligence-cases/mine").then((res) => res.data);
}

export function getIntelligenceCases(params) {
  return api.get("/intelligence-cases", { params }).then((res) => res.data);
}

export function getOfficersList() {
  return api.get("/intelligence-cases/officers/list").then((res) => res.data);
}

export function getIntelligenceCase(id) {
  return api.get(`/intelligence-cases/${id}`).then((res) => res.data);
}

export function assignIntelligenceCase(id, officerId) {
  return api.patch(`/intelligence-cases/${id}/assign`, { officerId }).then((res) => res.data);
}

export function verifyIntelligenceCase(id, data) {
  return api.patch(`/intelligence-cases/${id}/verify`, data).then((res) => res.data);
}

export function updateIntelligenceCaseStatus(id, status, notes) {
  return api.patch(`/intelligence-cases/${id}/status`, { status, notes }).then((res) => res.data);
}

export function resolveIntelligenceCase(id, data) {
  return api.post(`/intelligence-cases/${id}/resolve`, data).then((res) => res.data);
}

export function rejectIntelligenceCase(id, reason) {
  return api.post(`/intelligence-cases/${id}/reject`, { reason }).then((res) => res.data);
}

export function submitIntelligenceCaseFeedback(id, data) {
  return api.post(`/intelligence-cases/${id}/feedback`, data).then((res) => res.data);
}

export function getOfficerAnalytics() {
  return api.get("/intelligence-cases/analytics/officers").then((res) => res.data);
}
