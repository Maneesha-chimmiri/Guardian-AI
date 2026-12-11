import api from "./api";

export function getBoundaries(params) {
  return api.get("/boundaries", { params }).then((res) => res.data);
}

export function getBoundary(id) {
  return api.get(`/boundaries/${id}`).then((res) => res.data);
}

export function lookupBoundary(lat, lng) {
  return api.get("/boundaries/lookup", { params: { lat, lng } }).then((res) => res.data);
}

export function createBoundary(data) {
  return api.post("/boundaries", data).then((res) => res.data);
}

export function updateBoundary(id, data) {
  return api.patch(`/boundaries/${id}`, data).then((res) => res.data);
}

export function deleteBoundary(id) {
  return api.delete(`/boundaries/${id}`).then((res) => res.data);
}
