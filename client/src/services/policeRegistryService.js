import api from "./api";

export function getPoliceRegistryEntries() {
  return api.get("/police-registry").then((res) => res.data);
}

export function createPoliceRegistryEntry(data) {
  return api.post("/police-registry", data).then((res) => res.data);
}
