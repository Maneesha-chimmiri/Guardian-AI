import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "../hooks/useLocation";
import { resizeImageToBase64 } from "../utils/image";
import {
  getMissingPersonReports,
  createMissingPersonReport,
  markMissingPersonFound,
} from "../services/missingPersonService";
import "./SafetyFeatures.css";

function MissingPersons() {
  const { user } = useAuth();
  const { location } = useLocation();
  const [reports, setReports] = useState([]);
  const [tab, setTab] = useState("active");
  const [form, setForm] = useState({ name: "", age: "", description: "", photo: "" });
  const [submitting, setSubmitting] = useState(false);
  const [markingId, setMarkingId] = useState(null);

  const loadReports = (status) => {
    getMissingPersonReports(status).then(setReports).catch(() => toast.error("Failed to load reports"));
  };

  useEffect(() => {
    loadReports(tab);
  }, [tab]);

  const handlePhoto = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const base64 = await resizeImageToBase64(file);
    setForm((f) => ({ ...f, photo: base64 }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await createMissingPersonReport({
        ...form,
        lastSeenLocation: location || undefined,
        lastSeenAt: new Date().toISOString(),
      });
      if (tab === "active") setReports((prev) => [created, ...prev]);
      setForm({ name: "", age: "", description: "", photo: "" });
      toast.success("Report filed");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to file report");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkFound = async (id) => {
    setMarkingId(id);
    try {
      await markMissingPersonFound(id);
      setReports((prev) => prev.filter((r) => r._id !== id));
      toast.success("Marked as found");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update report");
    } finally {
      setMarkingId(null);
    }
  };

  const isPolice = user?.role === "police";
  const canMarkFound = (report) => report.reportedBy?._id === user?.id || isPolice;

  return (
    <DashboardLayout>
      <div className="safety-page">
        <div className="safety-header">
          <h1>🔍 {isPolice ? "Missing Cases" : "Missing Persons"}</h1>
          <p>
            {isPolice
              ? "Missing person reports filed by citizens. Review the details and mark a case found once resolved."
              : "File a report for a missing person or browse active cases in your community."}
          </p>
        </div>

        {!isPolice && (
          <div className="safety-card">
            <h2>Report a Missing Person</h2>
            <form onSubmit={handleSubmit} style={{ display: "flex", gap: "15px", flexWrap: "wrap", marginTop: "15px" }}>
              <input
                className="safety-input"
                style={{ flex: 1 }}
                placeholder="Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
              <input
                className="safety-input"
                style={{ flex: 1 }}
                type="number"
                placeholder="Age"
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
              />
              <input
                className="safety-input"
                style={{ flex: 2 }}
                placeholder="Description (clothing, last seen details...)"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              <input type="file" accept="image/*" onChange={handlePhoto} />
              <button className="safety-btn" type="submit" disabled={submitting}>
                {submitting ? "Filing..." : "File Report"}
              </button>
            </form>
          </div>
        )}

        <div className="safety-tabs">
          <button className={`safety-tab ${tab === "active" ? "active" : ""}`} onClick={() => setTab("active")}>Active</button>
          <button className={`safety-tab ${tab === "found" ? "active" : ""}`} onClick={() => setTab("found")}>Found</button>
        </div>

        <div className="safety-grid">
          {reports.length === 0 && <p style={{ color: "#64748B" }}>No {tab} reports.</p>}
          {reports.map((report) => (
            <div className="safety-card" key={report._id} style={{ display: "flex", gap: "15px" }}>
              {report.photo ? (
                <img src={report.photo} alt={report.name} className="safety-thumb" style={{ width: "90px", height: "90px" }} />
              ) : (
                <div className="safety-thumb" style={{ width: "90px", height: "90px", background: "#E2E8F0" }} />
              )}
              <div style={{ flex: 1 }}>
                <h3>{report.name}{report.age ? `, ${report.age}` : ""}</h3>
                <p style={{ color: "#64748B", fontSize: "14px" }}>{report.description}</p>
                {report.lastSeenLocation?.lat && (
                  <p style={{ color: "#94A3B8", fontSize: "12px" }}>
                    Last seen: {report.lastSeenLocation.lat.toFixed(3)}, {report.lastSeenLocation.lng.toFixed(3)}
                  </p>
                )}
                <p style={{ color: "#94A3B8", fontSize: "12px" }}>Reported by {report.reportedBy?.name || "Unknown"}</p>
                {tab === "active" && canMarkFound(report) && (
                  <button className="safety-btn" style={{ marginTop: "10px" }} onClick={() => handleMarkFound(report._id)} disabled={markingId === report._id}>
                    Mark as Found
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}

export default MissingPersons;
