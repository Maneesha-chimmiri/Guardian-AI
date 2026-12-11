import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { FaClipboardList, FaCheckCircle, FaStar, FaClock, FaHourglassHalf, FaThumbsUp } from "react-icons/fa";
import DashboardLayout from "../layouts/DashboardLayout";
import { getOfficerAnalytics } from "../services/intelligenceCaseService";
import "./OfficerAnalytics.css";

const average = (values) => (values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null);

function OfficerAnalytics() {
  const [data, setData] = useState(null);

  const refresh = () => {
    getOfficerAnalytics().then(setData).catch(() => toast.error("Failed to load officer analytics"));
  };

  useEffect(() => {
    refresh();
  }, []);

  const officers = data?.officers || [];

  const overall = {
    totalAssigned: officers.reduce((sum, o) => sum + o.totalAssigned, 0),
    totalResolved: officers.reduce((sum, o) => sum + o.resolved, 0),
    averageRating: average(officers.map((o) => o.averageRating).filter((v) => v != null)),
    averageResponseTimeMinutes: average(officers.map((o) => o.averageResponseTimeMinutes).filter((v) => v != null)),
    averageResolutionTimeMinutes: average(officers.map((o) => o.averageResolutionTimeMinutes).filter((v) => v != null)),
    satisfactionRate: average(officers.map((o) => o.satisfactionRate).filter((v) => v != null)),
  };

  const STAT_TILES = [
    { key: "totalAssigned", label: "Total Cases Assigned", icon: <FaClipboardList />, color: "#2563EB", suffix: "" },
    { key: "totalResolved", label: "Cases Resolved", icon: <FaCheckCircle />, color: "#10B981", suffix: "" },
    { key: "averageRating", label: "Average Citizen Rating", icon: <FaStar />, color: "#F59E0B", suffix: "/5" },
    { key: "averageResponseTimeMinutes", label: "Average Response Time", icon: <FaClock />, color: "#7C3AED", suffix: " min" },
    { key: "averageResolutionTimeMinutes", label: "Average Resolution Time", icon: <FaHourglassHalf />, color: "#F97316", suffix: " min" },
    { key: "satisfactionRate", label: "Citizen Satisfaction", icon: <FaThumbsUp />, color: "#06B6D4", suffix: "%" },
  ];

  return (
    <DashboardLayout>
      <div className="oa-dashboard">
        <h1>📊 Officer Performance Analytics</h1>
        <p>Case load, response speed, resolution speed, and citizen satisfaction across every officer.</p>

        <div className="oa-stats-grid">
          {STAT_TILES.map((tile) => {
            const value = overall[tile.key];
            return (
              <div className="oa-stats-card" key={tile.key}>
                <div className="oa-stats-icon" style={{ background: tile.color }}>
                  {tile.icon}
                </div>
                <div>
                  <h2>{data ? (value != null ? `${value}${tile.suffix}` : "—") : "—"}</h2>
                  <p>{tile.label}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="oa-panel">
          <h2>📈 Monthly Performance</h2>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={data?.monthlyPerformance || []}>
              <defs>
                <linearGradient id="colorResolved" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#2563EB" stopOpacity={0.7} />
                  <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Area type="monotone" dataKey="resolved" stroke="#2563EB" fillOpacity={1} fill="url(#colorResolved)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="oa-panel">
          <h2>🏆 Top Performing Officers</h2>
          <ul className="oa-mini-list">
            {(data?.topPerformers || []).map((o, i) => (
              <li key={o.officerId}>
                <span>#{i + 1} {o.name}</span>
                <strong>{o.averageRating}/5 ★</strong>
              </li>
            ))}
            {data && !data.topPerformers?.length && <li>No rated resolutions yet.</li>}
          </ul>
        </div>

        <div className="oa-panel">
          <h2>All Officers</h2>
          <table>
            <thead>
              <tr>
                <th>Officer</th>
                <th>Assigned</th>
                <th>Resolved</th>
                <th>Avg Rating</th>
                <th>Avg Response</th>
                <th>Avg Resolution</th>
                <th>Satisfaction</th>
              </tr>
            </thead>
            <tbody>
              {officers.length ? (
                officers.map((o) => (
                  <tr key={o.officerId}>
                    <td>{o.name}</td>
                    <td>{o.totalAssigned}</td>
                    <td>{o.resolved}</td>
                    <td>{o.averageRating ?? "—"}</td>
                    <td>{o.averageResponseTimeMinutes != null ? `${o.averageResponseTimeMinutes} min` : "—"}</td>
                    <td>{o.averageResolutionTimeMinutes != null ? `${o.averageResolutionTimeMinutes} min` : "—"}</td>
                    <td>{o.satisfactionRate != null ? `${o.satisfactionRate}%` : "—"}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7}>No officer assignments yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default OfficerAnalytics;
