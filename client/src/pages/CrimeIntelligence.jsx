import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import LeafletMap from "../components/maps/LeafletMap";
import { useLocation } from "../hooks/useLocation";
import { getHeatmap, getNearbyIncidents, reportCrime } from "../services/crimeService";
import { requestReportOtp } from "../services/trustService";
import { getNearbyPoliceStations } from "../services/mapService";
import { getSocket } from "../services/socket";
import "./CrimeIntelligence.css";

const RISK_COLORS = { low: "#10B981", medium: "#F59E0B", high: "#F97316", very_high: "#EF4444" };
const RISK_LABELS = { low: "Low Risk", medium: "Medium Risk", high: "High Risk", very_high: "Very High Risk" };

const CRIME_TYPES = ["theft", "robbery", "assault", "harassment", "other"];

function CrimeIntelligence() {
  const { location, error } = useLocation({ watch: true });
  const [heatmap, setHeatmap] = useState([]);
  const [nearby, setNearby] = useState(null);
  const [station, setStation] = useState(null);
  const [form, setForm] = useState({ crimeType: "theft", description: "" });
  const [submitting, setSubmitting] = useState(false);
  const [otpNeeded, setOtpNeeded] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [requestingOtp, setRequestingOtp] = useState(false);

  const locationKey = location ? `${location.lat.toFixed(3)},${location.lng.toFixed(3)}` : null;

  const refresh = () => {
    getHeatmap().then(setHeatmap).catch(() => {});
    if (location) {
      getNearbyIncidents(location.lat, location.lng, 3000).then(setNearby).catch(() => {});
    }
  };

  useEffect(() => {
    getHeatmap().then(setHeatmap).catch(() => toast.error("Failed to load crime heatmap"));
  }, []);

  useEffect(() => {
    if (!location) return;
    getNearbyIncidents(location.lat, location.lng, 3000)
      .then(setNearby)
      .catch(() => toast.error("Failed to load area crime risk"));
    getNearbyPoliceStations(location)
      .then((stations) => setStation(stations[0] || null))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationKey]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    socket.on("crime:incident-created", refresh);
    socket.on("crime:incident-updated", refresh);

    return () => {
      socket.off("crime:incident-created", refresh);
      socket.off("crime:incident-updated", refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationKey]);

  const markers = useMemo(() => {
    if (!location) return [];
    const me = { id: "me", lat: location.lat, lng: location.lng, label: "You are here", highlight: true };
    const incidentMarkers = (nearby?.recentIncidents || []).map((i) => ({
      id: i._id,
      lat: i.lat,
      lng: i.lng,
      label: `${i.crimeType} · ${i.reportCount} report(s)`,
    }));
    const stationMarker = station ? [{ id: station.id, lat: station.lat, lng: station.lng, label: station.name }] : [];
    return [me, ...incidentMarkers, ...stationMarker];
  }, [location, nearby, station]);

  const handleRequestOtp = async () => {
    setRequestingOtp(true);
    try {
      const result = await requestReportOtp();
      toast.success(result.message);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send OTP");
    } finally {
      setRequestingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!location) {
      toast.error("Waiting for your location...");
      return;
    }
    setSubmitting(true);
    try {
      const result = await reportCrime({
        crimeType: form.crimeType,
        lat: location.lat,
        lng: location.lng,
        description: form.description,
        otpCode: otpNeeded ? otpCode : undefined,
      });
      if (result.spam) {
        toast.error("Report looks incomplete and was flagged as spam.");
      } else if (result.merged) {
        toast.success(`Added as witness report #${result.incident.reportCount} to an existing incident.`);
      } else {
        toast.success("New incident created and sent to police.");
      }
      setForm({ ...form, description: "" });
      setOtpNeeded(false);
      setOtpCode("");
      refresh();
    } catch (err) {
      if (err.response?.data?.otpRequired) {
        setOtpNeeded(true);
        toast.error(err.response.data.message);
      } else {
        toast.error(err.response?.data?.message || "Failed to submit report");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="crime-intel-page">
        <h1>🧭 Crime Intelligence</h1>
        <p>{error ? error : "Real-time crime risk for your current area, powered by Guardian AI."}</p>

        <div className="crime-intel-grid">
          <div className="crime-intel-card">
            <LeafletMap center={location} height={480} markers={markers} heatmapPoints={heatmap} />
          </div>

          <div className="crime-intel-side">
            <div className="crime-intel-card">
              <div className="crime-intel-risk-header">
                <h2>{nearby ? nearby.riskScore : "—"}</h2>
                {nearby && (
                  <span className="crime-risk-badge" style={{ background: RISK_COLORS[nearby.riskLevel] }}>
                    {RISK_LABELS[nearby.riskLevel]}
                  </span>
                )}
              </div>
              <p>Crime score for your current area (0-100)</p>
            </div>

            <div className="crime-intel-card">
              <h3>Most Common Crimes Nearby</h3>
              {nearby?.commonCrimeTypes?.length ? (
                <ul className="crime-intel-list">
                  {nearby.commonCrimeTypes.map((c) => (
                    <li key={c.crimeType}>
                      <span>{c.crimeType}</span>
                      <span>{c.count}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No recent crime reports nearby.</p>
              )}
            </div>

            <div className="crime-intel-card">
              <h3>Nearest Police Station</h3>
              <p>{station ? `${station.name} · ${station.distanceKm} km away` : "Looking for nearby stations..."}</p>
            </div>

            <div className="crime-intel-card">
              <h3>Area Safety Tips</h3>
              <p>{nearby?.safetyRecommendation || "Fetching safety recommendation..."}</p>
            </div>
          </div>
        </div>

        <div className="crime-intel-card">
          <h3>Report an Incident</h3>
          <form className="crime-report-form" onSubmit={handleSubmit}>
            <select
              value={form.crimeType}
              onChange={(e) => setForm({ ...form, crimeType: e.target.value })}
            >
              {CRIME_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="What happened? (e.g. 'My phone was stolen near the market')"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
            />
            <button className="contact-btn" type="submit" disabled={submitting || !location}>
              {submitting ? "Submitting..." : "Submit Report"}
            </button>
          </form>

          {otpNeeded && (
            <div className="crime-otp-box">
              <p>Your account needs OTP verification before this report can be submitted.</p>
              <div className="crime-otp-row">
                <input
                  type="text"
                  placeholder="Enter 6-digit code"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                />
                <button type="button" className="contact-btn" onClick={handleRequestOtp} disabled={requestingOtp}>
                  {requestingOtp ? "Sending..." : "Send Code"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="crime-intel-card">
          <h3>Recent Incidents Nearby</h3>
          {nearby?.recentIncidents?.length ? (
            <table>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Reports</th>
                  <th>Status</th>
                  <th>Last Reported</th>
                </tr>
              </thead>
              <tbody>
                {nearby.recentIncidents.map((i) => (
                  <tr key={i._id}>
                    <td>{i.crimeType}</td>
                    <td>{i.reportCount}</td>
                    <td>{i.status}</td>
                    <td>{new Date(i.lastReportedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>No recent incidents reported in your area.</p>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export default CrimeIntelligence;
