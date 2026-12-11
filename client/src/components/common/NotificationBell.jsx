import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaBell } from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";
import { useNotificationCount } from "../../hooks/useNotifications";
import { getNotifications, getUnreadCount, markNotificationRead, markAllNotificationsRead } from "../../services/notificationService";
import { getSocket } from "../../services/socket";
import "./NotificationBell.css";

// Composes two notification sources: the pre-existing live SOS badge tick
// (useNotificationCount - ephemeral, resets on open) with the persisted
// Criminal Intelligence workflow notifications (Feature 6/11) added here.
function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { count: sosCount, clear: clearSosCount } = useNotificationCount();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef(null);

  const refreshUnreadCount = () => {
    getUnreadCount().then((r) => setUnreadCount(r.count)).catch(() => {});
  };

  useEffect(() => {
    if (!user) return;
    refreshUnreadCount();
  }, [user]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onNew = (notification) => {
      setNotifications((prev) => [notification, ...prev]);
      setUnreadCount((c) => c + 1);
    };
    socket.on("notification:new", onNew);
    return () => socket.off("notification:new", onNew);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleToggle = () => {
    clearSosCount();
    if (!open) {
      getNotifications().then(setNotifications).catch(() => {});
    }
    setOpen((o) => !o);
  };

  const handleNotificationClick = async (notification) => {
    if (!notification.read) {
      try {
        await markNotificationRead(notification._id);
        setNotifications((prev) => prev.map((n) => (n._id === notification._id ? { ...n, read: true } : n)));
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // non-fatal - the notification just stays unread
      }
    }
    setOpen(false);
    if (notification.caseId) navigate(user?.role === "police" ? "/intelligence-dashboard" : "/my-cases");
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {
      // non-fatal
    }
  };

  const totalBadge = unreadCount + sosCount;

  return (
    <div className="notification-bell" ref={containerRef}>
      <button className="notification-btn" onClick={handleToggle} aria-label="Notifications">
        <FaBell />
        {totalBadge > 0 && <span className="notification-badge">{totalBadge > 9 ? "9+" : totalBadge}</span>}
      </button>

      {open && (
        <div className="notification-dropdown">
          <div className="notification-dropdown-header">
            <h4>Notifications</h4>
            {notifications.some((n) => !n.read) && (
              <button onClick={handleMarkAllRead} className="notification-mark-all">
                Mark all read
              </button>
            )}
          </div>
          <div className="notification-dropdown-list">
            {notifications.length ? (
              notifications.map((n) => (
                <button
                  key={n._id}
                  className={`notification-item ${n.read ? "" : "notification-item-unread"}`}
                  onClick={() => handleNotificationClick(n)}
                >
                  <strong>{n.title}</strong>
                  <p>{n.message}</p>
                  <span>{new Date(n.createdAt).toLocaleString()}</span>
                </button>
              ))
            ) : (
              <p className="notification-empty">No notifications yet.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
