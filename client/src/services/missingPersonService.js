import api from "./api";

export function getMissingPersonReports(status) {
  return api
    .get("/missing-persons", { params: status ? { status } : undefined })
    .then((res) => res.data);
}

export function createMissingPersonReport(data) {
  return api.post("/missing-persons", data).then((res) => res.data);
}

export function markMissingPersonFound(id) {
  return api.patch(`/missing-persons/${id}/found`).then((res) => res.data);
}
