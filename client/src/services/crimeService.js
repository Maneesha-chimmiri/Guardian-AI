import api from "./api";

export function reportCrime({ crimeType, lat, lng, severity, description, photos, videos, otpCode }) {
  return api
    .post("/crime/report", { crimeType, lat, lng, severity, description, photos, videos, otpCode })
    .then((res) => res.data);
}

export function getHeatmap() {
  return api.get("/crime/heatmap").then((res) => res.data);
}

export function getNearbyIncidents(lat, lng, radiusMeters) {
  return api.get("/crime/nearby", { params: { lat, lng, radiusMeters } }).then((res) => res.data);
}

export function getStatistics() {
  return api.get("/crime/statistics").then((res) => res.data);
}

export function getDashboard() {
  return api.get("/crime/dashboard").then((res) => res.data);
}

export function getIncidents(params) {
  return api.get("/crime/incidents", { params }).then((res) => res.data);
}

export function getIncident(id) {
  return api.get(`/crime/incident/${id}`).then((res) => res.data);
}

export function getPatrolPriority(boundaryId, params) {
  return api.get("/crime/patrol-priority", { params: { boundaryId, ...params } }).then((res) => res.data);
}

export function mergeIncidents(primaryId, secondaryId) {
  return api.post("/crime/merge", { primaryId, secondaryId }).then((res) => res.data);
}
