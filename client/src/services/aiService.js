import axios from "axios";
import api from "./api";

const ml = axios.create({
  baseURL: import.meta.env.VITE_ML_URL,
});

export function detectWeapon(file) {
  const form = new FormData();
  form.append("file", file);
  return ml.post("/detect/weapon", form).then((res) => res.data);
}

export function detectVoiceDistress(file, triggerPhrase) {
  const form = new FormData();
  form.append("file", file);
  if (triggerPhrase) form.append("trigger_phrase", triggerPhrase);
  return ml.post("/detect/voice", form).then((res) => res.data);
}

export function sendChatMessage(messages) {
  return api.post("/ai/chat", { messages }).then((res) => res.data);
}

export function getAiStatus() {
  return api.get("/ai/status").then((res) => res.data);
}
