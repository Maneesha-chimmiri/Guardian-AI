import api from "./api";

export function getNotifications() {
  return api.get("/notifications").then((res) => res.data);
}

export function getUnreadCount() {
  return api.get("/notifications/unread-count").then((res) => res.data);
}

export function markNotificationRead(id) {
  return api.patch(`/notifications/${id}/read`).then((res) => res.data);
}

export function markAllNotificationsRead() {
  return api.patch("/notifications/read-all").then((res) => res.data);
}
