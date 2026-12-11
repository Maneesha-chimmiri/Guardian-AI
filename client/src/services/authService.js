import api from "./api";

export function signup(data) {
  return api.post("/auth/signup", data).then((res) => res.data);
}

export function signupPolice(data) {
  return api.post("/auth/signup/police", data).then((res) => res.data);
}

export function login(data) {
  return api.post("/auth/login", data).then((res) => res.data);
}

export function getMe() {
  return api.get("/auth/me").then((res) => res.data);
}

export function updateProfile(data) {
  return api.patch("/auth/me", data).then((res) => res.data);
}
