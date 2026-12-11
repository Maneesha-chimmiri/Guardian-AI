import api from "./api";

export function getAreaRisk(lat, lng, radiusMeters) {
  return api
    .get("/safety-intel/risk", { params: { lat, lng, radiusMeters } })
    .then((res) => res.data);
}

export function getRiskZones() {
  return api.get("/safety-intel/zones").then((res) => res.data);
}

export function getCyberSummary() {
  return api.get("/safety-intel/cyber-summary").then((res) => res.data);
}
