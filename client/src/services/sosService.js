import api from "./api";

export function triggerSOS({ lat, lng, message, locationSource, locationCapturedAt }) {
  return api.post("/sos", { lat, lng, message, locationSource, locationCapturedAt }).then((res) => res.data);
}

export function getActiveSOS() {
  return api.get("/sos").then((res) => res.data);
}

export function getMySOS() {
  return api.get("/sos/mine").then((res) => res.data);
}

export function resolveSOS(id) {
  return api.patch(`/sos/${id}/resolve`).then((res) => res.data);
}

export function cancelSOS(id) {
  return api.patch(`/sos/${id}/cancel`).then((res) => res.data);
}
