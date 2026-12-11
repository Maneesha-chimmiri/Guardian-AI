import { useEffect, useState } from "react";
import { getSocket } from "../services/socket";
import { useAuth } from "../context/AuthContext";

// Police get notified of new incoming SOS alerts; citizens get notified when
// police acknowledge/resolve the alert they sent. Badge count is real, driven
// by live Socket.io events - not a placeholder.
export function useNotificationCount() {
  const { user } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    const socket = getSocket();
    if (!socket || !user) return;

    const increment = () => setCount((c) => c + 1);
    const event = user.role === "police" ? "sos:new" : "sos:ack";

    socket.on(event, increment);
    return () => socket.off(event, increment);
  }, [user]);

  const clear = () => setCount(0);

  return { count, clear };
}
