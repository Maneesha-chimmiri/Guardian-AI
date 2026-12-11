import { Fragment, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FaClipboardList, FaCheckCircle, FaExclamationTriangle, FaUserShield, FaBan, FaChartLine } from "react-icons/fa";
import DashboardLayout from "../layouts/DashboardLayout";
import { getTrustProfiles, getTrustProfileDetail, getTrustAnalytics, reviewReportAssessment } from "../services/trustService";
import "./TrustDashboard.css";

const STAT_TILES = [
  { key: "totalReports", label: "Total Reports", icon: <FaClipboardList />, color: "#2563EB" },
  { key: "verifiedReports", label: "Verified Reports", icon: <FaCheckCircle />, color: "#10B981" },
  { key: "fakeReports", label: "Fake Reports", icon: <FaExclamationTriangle />, color: "#EF4444" },
  { key: "spamReports", label: "Spam Reports", icon: <FaBan />, color: "#F97316" },
  { key: "blockedAccounts", label: "In Review Mode", icon: <FaUserShield />, color: "#7C3AED" },
  { key: "averageTrustScore", label: "Average Trust Score", icon: <FaChartLine />, color: "#F59E0B" },
];

const REVIEW_OPTIONS = [
  { value: "genuine", label: "✓ Genuine" },
  { value: "fake", label: "✗ Fake" },
  { value: "needs_investigation", label: "Needs Investigation" },
  { value: "accidental_trigger", label: "Accidental Trigger" },
];

function TrustDashboard() {
  const [profiles, setProfiles] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [expandedUserId, setExpandedUserId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const refresh = () => {
    getTrustProfiles().then(setProfiles).catch(() => toast.error("Failed to load trust profiles"));
    getTrustAnalytics().then(setAnalytics).catch(() => {});
  };

  useEffect(() => {
    refresh();
  }, []);

  const toggleDetail = async (userId) => {
    if (expandedUserId === userId) {
      setExpandedUserId(null);
      setDetail(null);
      return;
    }
    setExpandedUserId(userId);
    try {
      setDetail(await getTrustProfileDetail(userId));
    } catch {
      toast.error("Failed to load citizen history");
    }
  };

  const handleReview = async (assessmentId, decision) => {
    setBusyId(assessmentId);
    try {
      await reviewReportAssessment(assessmentId, decision);
      toast.success("Review recorded");
      if (expandedUserId) setDetail(await getTrustProfileDetail(expandedUserId));
      refresh();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to record review");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="trust-dashboard">
        <h1>🛡️ Spam &amp; Fake Incident Detection</h1>
        <p>AI-assessed trust scores and report authenticity, with police review feeding back into each citizen's score.</p>

        <div className="trust-stats-grid">
          {STAT_TILES.map((tile) => (
            <div className="trust-stats-card" key={tile.key}>
              <div className="trust-stats-icon" style={{ background: tile.color }}>
                {tile.icon}
              </div>
              <div>
                <h2>{analytics ? analytics[tile.key] : "—"}</h2>
                <p>{tile.label}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="trust-panel">
          <h2>📈 Daily Spam Trend</h2>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={analytics?.dailySpamTrend || []}>
              <defs>
                <linearGradient id="colorSpamTrend" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EF4444" stopOpacity={0.7} />
                  <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Area type="monotone" dataKey="count" stroke="#EF4444" fillOpacity={1} fill="url(#colorSpamTrend)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="trust-dashboard-grid">
          <div className="trust-panel">
            <h2>🏆 Top Trusted Citizens</h2>
            <ul className="trust-mini-list">
              {(analytics?.topTrustedCitizens || []).map((c, i) => (
                <li key={i}>
                  <span>{c.name || "Unknown"}</span>
                  <strong>{c.trustScore}</strong>
                </li>
              ))}
            </ul>
          </div>
          <div className="trust-panel">
            <h2>⚠️ Most Suspicious Accounts</h2>
            <ul className="trust-mini-list">
              {(analytics?.mostSuspiciousAccounts || []).map((c, i) => (
                <li key={i}>
                  <span>{c.name || "Unknown"}</span>
                  <strong>{c.trustScore}</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="trust-panel">
          <h2>Citizen Trust Profiles</h2>
          <table>
            <thead>
              <tr>
                <th>Citizen</th>
                <th>Trust Score</th>
                <th>Spam Score</th>
                <th>Status</th>
                <th>Restriction</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {profiles.length ? (
                profiles.map((p) => (
                  <Fragment key={p.userId}>
                    <tr>
                      <td>{p.name}</td>
                      <td>{p.trustScore}</td>
                      <td>{p.latestSpamConfidence}%</td>
                      <td>
                        <span className={`trust-badge trust-${p.classification}`}>
                          {p.badge} {p.label}
                        </span>
                      </td>
                      <td>{p.restrictionLevel === "none" ? "—" : p.restrictionLevel.replace("_", " ")}</td>
                      <td>
                        <button className="trust-view-btn" onClick={() => toggleDetail(p.userId)}>
                          {expandedUserId === p.userId ? "Hide" : "History"}
                        </button>
                      </td>
                    </tr>
                    {expandedUserId === p.userId && (
                      <tr>
                        <td colSpan={6}>
                          {!detail ? (
                            <p>Loading...</p>
                          ) : (
                            <div className="trust-detail">
                              <div className="trust-detail-stats">
                                <span>Total Reports: {detail.profile.totalReports}</span>
                                <span>Verified: {detail.profile.verifiedReports}</span>
                                <span>False: {detail.profile.falseReports}</span>
                                <span>Cancelled: {detail.profile.cancelledReports}</span>
                                <span>SOS Triggers: {detail.profile.sosTriggerCount}</span>
                                <span>Avg. Accuracy: {detail.profile.averageResponseAccuracy}%</span>
                              </div>

                              <table className="trust-timeline-table">
                                <thead>
                                  <tr>
                                    <th>Type</th>
                                    <th>Spam</th>
                                    <th>Authenticity</th>
                                    <th>Flags</th>
                                    <th>Decision</th>
                                    <th></th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {detail.timeline.map((t) => (
                                    <tr key={t._id}>
                                      <td>{t.sourceType}</td>
                                      <td>{t.spamConfidence}%</td>
                                      <td>{t.authenticityScore}%</td>
                                      <td>{t.spamFlags.join(", ") || "—"}</td>
                                      <td>{t.policeDecision}</td>
                                      <td>
                                        {t.policeDecision === "pending" && (
                                          <select
                                            defaultValue=""
                                            disabled={busyId === t._id}
                                            onChange={(e) => e.target.value && handleReview(t._id, e.target.value)}
                                          >
                                            <option value="" disabled>
                                              Review...
                                            </option>
                                            {REVIEW_OPTIONS.map((o) => (
                                              <option key={o.value} value={o.value}>
                                                {o.label}
                                              </option>
                                            ))}
                                          </select>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>No citizen trust profiles yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default TrustDashboard;
