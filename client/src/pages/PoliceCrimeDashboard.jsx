import { Fragment, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FaClipboardList, FaLayerGroup, FaCopy, FaExclamationTriangle, FaCalendarDay } from "react-icons/fa";
import DashboardLayout from "../layouts/DashboardLayout";
import LeafletMap from "../components/maps/LeafletMap";
import { getDashboard, getHeatmap, getIncident } from "../services/crimeService";
import { getSocket } from "../services/socket";
import "./PoliceCrimeDashboard.css";

const STAT_TILES = [
  { key: "totalReports", label: "Total Reports", icon: <FaClipboardList />, color: "#2563EB" },
  { key: "uniqueIncidents", label: "Unique Incidents", icon: <FaLayerGroup />, color: "#10B981" },
  { key: "duplicateReportsRemoved", label: "Duplicate Reports Removed", icon: <FaCopy />, color: "#7C3AED" },
  { key: "spamReportsFiltered", label: "Spam Reports Filtered", icon: <FaExclamationTriangle />, color: "#EF4444" },
  { key: "todaysCrimeCount", label: "Today's Crime Count", icon: <FaCalendarDay />, color: "#F59E0B" },
];

function PoliceCrimeDashboard() {
  const [stats, setStats] = useState(null);
  const [heatmap, setHeatmap] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [expandedDetail, setExpandedDetail] = useState(null);

  const refresh = () => {
    getDashboard().then(setStats).catch(() => toast.error("Failed to load crime dashboard"));
    getHeatmap().then(setHeatmap).catch(() => {});
  };

  useEffect(() => {
    refresh();
    const socket = getSocket();
    if (!socket) return;

    const onUpdate = () => refresh();
    socket.on("crime:incident-created", onUpdate);
    socket.on("crime:incident-updated", onUpdate);

    return () => {
      socket.off("crime:incident-created", onUpdate);
      socket.off("crime:incident-updated", onUpdate);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleExpand = async (incident) => {
    if (expandedId === incident._id) {
      setExpandedId(null);
      setExpandedDetail(null);
      return;
    }
    setExpandedId(incident._id);
    try {
      const detail = await getIncident(incident._id);
      setExpandedDetail(detail);
    } catch {
      toast.error("Failed to load incident detail");
    }
  };

  const mapCenter = heatmap[0] ? { lat: heatmap[0].lat, lng: heatmap[0].lng } : { lat: 20.5937, lng: 78.9629 };

  return (
    <DashboardLayout>
      <div className="crime-dashboard">
        <h1>🚨 Crime Intelligence Dashboard</h1>
        <p>Live incident tracking, duplicate detection, and area risk analytics.</p>

        <div className="crime-stats-grid">
          {STAT_TILES.map((tile) => (
            <div className="crime-stats-card" key={tile.key}>
              <div className="crime-stats-icon" style={{ background: tile.color }}>
                {tile.icon}
              </div>
              <div>
                <h2>{stats ? stats[tile.key] : "—"}</h2>
                <p>{tile.label}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="crime-dashboard-panel">
          <h2>🗺️ Crime Heatmap</h2>
          <LeafletMap center={mapCenter} zoom={12} height={420} heatmapPoints={heatmap} />
        </div>

        <div className="crime-dashboard-grid">
          <div className="crime-dashboard-panel">
            <h2>📈 Monthly Crime Trend</h2>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={stats?.monthlyTrend || []}>
                <defs>
                  <linearGradient id="colorCrimeTrend" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Area type="monotone" dataKey="cases" stroke="#2563EB" fillOpacity={1} fill="url(#colorCrimeTrend)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="crime-dashboard-panel">
            <h2>📊 Crime by Category</h2>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={stats?.categoryDistribution || []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="crimeType" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#7C3AED" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="crime-dashboard-panel">
          <h2>📍 Most Dangerous Areas</h2>
          <table>
            <thead>
              <tr>
                <th>Area</th>
                <th>Incidents</th>
                <th>Risk Score</th>
                <th>Risk Level</th>
              </tr>
            </thead>
            <tbody>
              {stats?.mostDangerousAreas?.length ? (
                stats.mostDangerousAreas.map((zone) => (
                  <tr key={zone.label}>
                    <td>{zone.label}</td>
                    <td>{zone.incidentCount}</td>
                    <td>{zone.riskScore}</td>
                    <td>
                      <span className={`risk-pill risk-${zone.riskLevel}`}>{zone.riskLevel.replace("_", " ")}</span>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4}>No incidents recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="crime-dashboard-panel">
          <h2>🕒 Recent Incidents</h2>
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>Location</th>
                <th>Reports</th>
                <th>Confidence</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {stats?.recentIncidents?.length ? (
                stats.recentIncidents.map((incident) => (
                  <Fragment key={incident._id}>
                    <tr>
                      <td>{incident.crimeType}</td>
                      <td>
                        {incident.lat.toFixed(4)}, {incident.lng.toFixed(4)}
                      </td>
                      <td>{incident.reportCount}</td>
                      <td>{incident.confidence}%</td>
                      <td>{incident.status}</td>
                      <td>
                        <button className="crime-witness-btn" onClick={() => toggleExpand(incident)}>
                          {expandedId === incident._id ? "Hide" : "Witness Reports"}
                        </button>
                      </td>
                    </tr>
                    {expandedId === incident._id && (
                      <tr>
                        <td colSpan={6}>
                          <div className="witness-reports">
                            {expandedDetail?.reports?.length ? (
                              expandedDetail.reports.map((r) => (
                                <div className="witness-report" key={r._id}>
                                  <strong>{r.reportedBy?.name || "Anonymous"}</strong>: {r.description}
                                  {typeof r.similarityScore === "number" && (
                                    <span className="witness-score">
                                      {" "}
                                      ({Math.round(r.similarityScore * 100)}% match)
                                    </span>
                                  )}
                                </div>
                              ))
                            ) : (
                              <p>Loading witness reports...</p>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>No incidents reported yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default PoliceCrimeDashboard;
