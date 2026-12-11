import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import LeafletMap from "../components/maps/LeafletMap";
import { getActiveSOS, resolveSOS } from "../services/sosService";
import { getSocket } from "../services/socket";
import "./PoliceDashboard.css";

function PoliceDashboard() {
  const [alerts, setAlerts] = useState([]);
  const [resolvingId, setResolvingId] = useState(null);

  useEffect(() => {
    getActiveSOS().then(setAlerts).catch(() => toast.error("Failed to load active alerts"));

    const socket = getSocket();
    if (!socket) return;

    const onNew = (alert) => {
      setAlerts((prev) => [alert, ...prev]);
      toast(`🚨 New SOS from ${alert.user?.name || "citizen"}`);
    };

    const onResolved = ({ id }) => {
      setAlerts((prev) => prev.filter((a) => a._id !== id && a.id !== id));
    };

    const onLocation = ({ alertId, lat, lng }) => {
      setAlerts((prev) => prev.map((a) => (a._id === alertId ? { ...a, lat, lng } : a)));
    };

    socket.on("sos:new", onNew);
    socket.on("sos:resolved", onResolved);
    socket.on("sos:location", onLocation);

    return () => {
      socket.off("sos:new", onNew);
      socket.off("sos:resolved", onResolved);
      socket.off("sos:location", onLocation);
    };
  }, []);

  const handleResolve = async (id) => {
    setResolvingId(id);
    try {
      await resolveSOS(id);
      setAlerts((prev) => prev.filter((a) => a._id !== id));
      toast.success("Alert resolved");
    } catch {
      toast.error("Failed to resolve alert");
    } finally {
      setResolvingId(null);
    }
  };

  const markers = useMemo(
    () =>
      alerts
        .filter((a) => a.lat && a.lng)
        .map((a) => ({ id: a._id, lat: a.lat, lng: a.lng, label: a.user?.name || "SOS Alert", highlight: true })),
    [alerts]
  );

  const mapCenter = markers[0] ? { lat: markers[0].lat, lng: markers[0].lng } : { lat: 20.5937, lng: 78.9629 };

  return (
    <DashboardLayout>
      <div className="police-dashboard">
        <h1>👮 Police Dashboard</h1>
        <p>Live SOS alerts from citizens, updated in real time.</p>

        <div className="police-grid">
          <div className="police-card">
            <h2>{alerts.length}</h2>
            <p>Active SOS Alerts</p>
          </div>

          <div className="police-card">
            <h2>{new Set(alerts.map((a) => a.user?._id)).size}</h2>
            <p>Citizens Affected</p>
          </div>

          <div className="police-card">
            <h2>Live</h2>
            <p>Socket Connection</p>
          </div>

          <div className="police-card">
            <h2>{alerts.filter((a) => a.status === "active").length}</h2>
            <p>Unresolved Cases</p>
          </div>

          <Link to="/intelligence-dashboard" className="police-card police-card-link">
            <h2>🕵️</h2>
            <p>Intelligence Cases</p>
          </Link>
        </div>

        <div className="alert-table" style={{ marginBottom: "30px" }}>
          <LeafletMap center={mapCenter} zoom={12} height={400} markers={markers} />
        </div>

        <div className="alert-table">
          <table>
            <thead>
              <tr>
                <th>Citizen</th>
                <th>Phone</th>
                <th>Location</th>
                <th>Time</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {alerts.length === 0 ? (
                <tr>
                  <td colSpan={6}>No active SOS alerts.</td>
                </tr>
              ) : (
                alerts.map((a) => (
                  <tr key={a._id}>
                    <td>{a.user?.name || "Unknown"}</td>
                    <td>{a.user?.phone || "—"}</td>
                    <td>{a.lat?.toFixed(4)}, {a.lng?.toFixed(4)}</td>
                    <td>{new Date(a.createdAt).toLocaleTimeString()}</td>
                    <td>{a.status}</td>
                    <td>
                      <button
                        className="resolve-btn"
                        onClick={() => handleResolve(a._id)}
                        disabled={resolvingId === a._id}
                      >
                        Resolve
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default PoliceDashboard;
