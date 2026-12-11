import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import LeafletMap from "../components/maps/LeafletMap";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../hooks/useLocation";
import { getAreaRisk, getRiskZones, getCyberSummary } from "../services/safetyIntelService";
import { getBoundaries } from "../services/boundaryService";
import { getPatrolPriority } from "../services/crimeService";
import {
  FaUserLock,
  FaNetworkWired,
  FaKey,
  FaLaptop,
  FaUserSecret,
} from "react-icons/fa";
import "./SafetyFeatures.css";
import "./NightSafety.css";

const TIPS = {
  very_high: [
    "Avoid walking alone through this area right now — take a well-lit, populated route instead.",
    "Share your live location with a trusted contact until you reach your destination.",
    "Keep the SOS button within easy reach.",
  ],
  high: [
    "Avoid walking alone through this area right now — take a well-lit, populated route instead.",
    "Share your live location with a trusted contact until you reach your destination.",
  ],
  medium: [
    "Stay on main roads and avoid shortcuts through isolated areas.",
    "Let someone know your route and expected arrival time.",
  ],
  low: [
    "No unusual risk signals right now — still good practice to stay aware of your surroundings.",
  ],
};

const RISK_COLORS = { low: "#10B981", medium: "#F59E0B", high: "#F97316", very_high: "#EF4444" };
const RISK_LABELS = { low: "Low Risk", medium: "Medium Risk", high: "High Risk", very_high: "Very High Risk" };

const BOUNDARY_FILTERS = [
  { value: "my", label: "My Boundary" },
  { value: "nearby", label: "Nearby Boundaries" },
  { value: "district", label: "Entire District" },
  { value: "state", label: "Entire State" },
];

const CYBER_STAT_TILES = [
  { key: "lockedAccounts", label: "Locked Accounts", icon: <FaUserLock />, color: "#EF4444" },
  { key: "flaggedIps", label: "Flagged IPs", icon: <FaNetworkWired />, color: "#F97316" },
  { key: "otpAbuse", label: "OTP Abuse", icon: <FaKey />, color: "#F59E0B" },
  { key: "newDeviceLogins", label: "New-Device Logins", icon: <FaLaptop />, color: "#7C3AED" },
  { key: "torOrDisposable", label: "Tor / Disposable Flags", icon: <FaUserSecret />, color: "#2563EB" },
];

function NightSafety() {
  const { user } = useAuth();
  const isPoliceOrAdmin = user?.role === "police" || user?.role === "admin";
  const { location, error } = useLocation();
  const [risk, setRisk] = useState(null);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(false);

  const [boundaryFilter, setBoundaryFilter] = useState("my");
  const [boundaries, setBoundaries] = useState([]);
  const [selectedBoundaryId, setSelectedBoundaryId] = useState(null);
  const [cyberSummary, setCyberSummary] = useState(null);
  const [patrolPriority, setPatrolPriority] = useState(null);

  useEffect(() => {
    if (!location) return;
    setLoading(true);
    Promise.all([getAreaRisk(location.lat, location.lng), getRiskZones()])
      .then(([riskData, zoneData]) => {
        setRisk(riskData);
        setZones(zoneData);
      })
      .catch(() => toast.error("Failed to load safety intelligence"))
      .finally(() => setLoading(false));
  }, [location]);

  useEffect(() => {
    if (!isPoliceOrAdmin) return;
    getBoundaries({ filter: boundaryFilter })
      .then((list) => {
        setBoundaries(list);
        setSelectedBoundaryId(list[0]?._id ?? null);
      })
      .catch(() => toast.error("Failed to load police boundaries"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPoliceOrAdmin, boundaryFilter]);

  useEffect(() => {
    if (!isPoliceOrAdmin) return;
    getCyberSummary().then(setCyberSummary).catch(() => toast.error("Failed to load cyber-intelligence summary"));
  }, [isPoliceOrAdmin]);

  useEffect(() => {
    if (!isPoliceOrAdmin || !selectedBoundaryId) return;
    getPatrolPriority(selectedBoundaryId)
      .then(setPatrolPriority)
      .catch(() => toast.error("Failed to load patrol priority list"));
  }, [isPoliceOrAdmin, selectedBoundaryId]);

  const circles = zones
    .filter((z) => z.lat && z.lng)
    .map((z) => ({ id: z.id, lat: z.lat, lng: z.lng, radiusMeters: 200, color: z.isNight ? "#EF4444" : "#F59E0B" }));

  const cyberStats = cyberSummary
    ? {
        lockedAccounts: cyberSummary.lockedAccounts.count,
        flaggedIps: cyberSummary.flaggedIps.count,
        otpAbuse: cyberSummary.otpAbuse.count,
        newDeviceLogins: cyberSummary.newDeviceLogins.count,
        torOrDisposable:
          cyberSummary.torOrDisposableFlags.disposableEmailAccounts + cyberSummary.torOrDisposableFlags.torFlaggedDevices,
      }
    : {};

  return (
    <DashboardLayout>
      <div className="safety-page">
        <div className="safety-header">
          <h1>🌙 Night-Time Safety Intelligence</h1>
          <p>Risk assessment for your current area, based on real past SOS alerts, crime reports, and time of day.</p>
        </div>

        {error && <p style={{ color: "#EF4444" }}>{error}</p>}

        <div className="safety-grid">
          <div className="safety-card">
            {loading || !risk ? (
              <p>Loading risk assessment...</p>
            ) : (
              <>
                <h2 style={{ color: RISK_COLORS[risk.riskLevel] }}>
                  {RISK_LABELS[risk.riskLevel]} {risk.isNight ? "(Night hours)" : "(Daytime)"}
                </h2>
                <p style={{ color: "#64748B", marginTop: "8px" }}>
                  Score: {risk.riskScore}/100 · {risk.alertsConsidered.night} night and {risk.alertsConsidered.day} day
                  SOS alerts, {risk.crimeIncidentsConsidered} nearby crime report(s), within{" "}
                  {(risk.radiusMeters / 1000).toFixed(1)}km.
                  {risk.nearestPoliceBoundary && (
                    <> Nearest police jurisdiction: {risk.nearestPoliceBoundary.name} (
                      {(risk.nearestPoliceBoundary.distanceMeters / 1000).toFixed(1)}km away).</>
                  )}
                </p>
                <h3 style={{ marginTop: "20px", marginBottom: "10px" }}>Safety Tips</h3>
                <ul>
                  {TIPS[risk.riskLevel].map((tip, i) => (
                    <li key={i} style={{ marginBottom: "8px", color: "#334155" }}>{tip}</li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="safety-card">
            <h2>Alert History Map</h2>
            <p style={{ color: "#64748B", marginBottom: "10px", fontSize: "13px" }}>
              Red = past night-time SOS alerts, orange = daytime.
            </p>
            <LeafletMap
              center={location || { lat: 20.5937, lng: 78.9629 }}
              height={350}
              circles={circles}
              markers={location ? [{ id: "me", lat: location.lat, lng: location.lng, label: "You are here", highlight: true }] : []}
            />
          </div>
        </div>

        {isPoliceOrAdmin && (
          <div className="ns-police-section">
            <h2 className="ns-section-title">🕵️ Cyber Intelligence &amp; Jurisdiction</h2>

            <div className="ns-boundary-filter-row">
              {BOUNDARY_FILTERS.map((f) => (
                <button
                  key={f.value}
                  className={`ns-boundary-pill ${boundaryFilter === f.value ? "ns-boundary-pill-active" : ""}`}
                  onClick={() => setBoundaryFilter(f.value)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="ns-cyber-stats-grid">
              {CYBER_STAT_TILES.map((tile) => (
                <div className="ns-cyber-stats-card" key={tile.key}>
                  <div className="ns-cyber-stats-icon" style={{ background: tile.color }}>
                    {tile.icon}
                  </div>
                  <div>
                    <h3>{cyberSummary ? cyberStats[tile.key] : "—"}</h3>
                    <p>{tile.label}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="safety-card">
              <h2>🚓 Patrol Priority</h2>
              <p style={{ color: "#64748B", marginBottom: "10px", fontSize: "13px" }}>
                Highest-risk areas inside{" "}
                <select value={selectedBoundaryId || ""} onChange={(e) => setSelectedBoundaryId(e.target.value)}>
                  {boundaries.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                , ranked by risk — not a routed path, just where to prioritize.
              </p>
              {patrolPriority?.patrolList?.length ? (
                <ul className="ns-patrol-list">
                  {patrolPriority.patrolList.map((zone) => (
                    <li key={`${zone.lat}-${zone.lng}`}>
                      <span>
                        #{zone.rank} {zone.label}
                      </span>
                      <span>
                        {zone.riskScore}/100 · {zone.incidentCount} incident(s)
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No incident data for this boundary yet.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default NightSafety;
