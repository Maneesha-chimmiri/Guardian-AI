import api from "./api";

export function getTrustProfiles() {
  return api.get("/trust/profiles").then((res) => res.data);
}

export function getTrustProfileDetail(userId) {
  return api.get(`/trust/profiles/${userId}`).then((res) => res.data);
}

export function getReportAssessments(params) {
  return api.get("/trust/reports", { params }).then((res) => res.data);
}

export function reviewReportAssessment(id, decision, note) {
  return api.patch(`/trust/reports/${id}/review`, { decision, note }).then((res) => res.data);
}

export function getTrustAnalytics() {
  return api.get("/trust/analytics").then((res) => res.data);
}

export function requestReportOtp() {
  return api.post("/trust/otp/request").then((res) => res.data);
}
