import api from "./api";

export function getWards() {
  return api.get("/wards").then((res) => res.data);
}

export function addWard(data) {
  return api.post("/wards", data).then((res) => res.data);
}

export function setWardSafeZone(id, data) {
  return api.patch(`/wards/${id}/safe-zone`, data).then((res) => res.data);
}

export function updateWardLocation(id, data) {
  return api.patch(`/wards/${id}/location`, data).then((res) => res.data);
}

export function deleteWard(id) {
  return api.delete(`/wards/${id}`).then((res) => res.data);
}
