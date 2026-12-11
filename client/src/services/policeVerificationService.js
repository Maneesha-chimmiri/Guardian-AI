import api from "./api";

// Registration itself now happens via authService.js#signupPolice at signup
// time. Everything here is the admin-only review side (Step 6).

export function getPendingVerifications() {
  return api.get("/police-verification/pending").then((res) => res.data);
}

export function getFlaggedVerifications() {
  return api.get("/police-verification/flagged").then((res) => res.data);
}

export function getVerification(id) {
  return api.get(`/police-verification/${id}`).then((res) => res.data);
}

export function approveVerification(id) {
  return api.patch(`/police-verification/${id}/approve`).then((res) => res.data);
}

export function rejectVerification(id, reason) {
  return api.patch(`/police-verification/${id}/reject`, { reason }).then((res) => res.data);
}
