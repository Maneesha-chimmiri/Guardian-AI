import api from "./api";

export function getContacts() {
  return api.get("/contacts").then((res) => res.data);
}

export function addContact(data) {
  return api.post("/contacts", data).then((res) => res.data);
}

export function deleteContact(id) {
  return api.delete(`/contacts/${id}`).then((res) => res.data);
}

export function updateContact(id, data) {
  return api.patch(`/contacts/${id}`, data).then((res) => res.data);
}
