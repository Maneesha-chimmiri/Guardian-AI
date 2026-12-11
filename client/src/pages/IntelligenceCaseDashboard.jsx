import { Fragment, useEffect, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import LeafletMap from "../components/maps/LeafletMap";
import { useAuth } from "../context/AuthContext";
import { resizeImageToBase64, readFileAsBase64 } from "../utils/image";
import {
  getIntelligenceCases,
  getOfficersList,
  assignIntelligenceCase,
  verifyIntelligenceCase,
  updateIntelligenceCaseStatus,
  resolveIntelligenceCase,
  rejectIntelligenceCase,
} from "../services/intelligenceCaseService";
import { getSocket } from "../services/socket";
import "./IntelligenceCaseDashboard.css";

const STATUS_FILTERS = ["", "new", "under_review", "citizen_verified", "investigation_started", "action_taken", "resolved", "rejected"];

function formatMinutes(mins) {
  if (mins == null || Number.isNaN(mins)) return "—";
  if (mins < 60) return `${Math.round(mins)} min`;
  const hours = mins / 60;
  if (hours < 24) return `${Math.round(hours * 10) / 10} hrs`;
  return `${Math.round((hours / 24) * 10) / 10} days`;
}

function VerifyForm({ caseItem, onDone }) {
  const [form, setForm] = useState({ callStatus: "completed", callDurationSeconds: "", result: "", notes: "" });
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!form.result) {
      toast.error("Select a verification result");
      return;
    }
    setSaving(true);
    try {
      await verifyIntelligenceCase(caseItem._id, { ...form, callDurationSeconds: Number(form.callDurationSeconds) || undefined });
      toast.success("Verification saved");
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save verification");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="icd-action-box">
      <h4>Verify Citizen</h4>
      <div className="icd-form-grid">
        <select value={form.callStatus} onChange={(e) => setForm({ ...form, callStatus: e.target.value })}>
          <option value="completed">Call Completed</option>
          <option value="no_answer">No Answer</option>
          <option value="unable_to_contact">Unable to Contact</option>
        </select>
        <input
          type="number"
          placeholder="Call duration (seconds)"
          value={form.callDurationSeconds}
          onChange={(e) => setForm({ ...form, callDurationSeconds: e.target.value })}
        />
      </div>
      <div className="icd-pill-row">
        {[
          ["confirmed", "✓ Information Confirmed"],
          ["false_information", "✗ False Information"],
          ["unable_to_contact", "Unable to Contact"],
          ["needs_further_investigation", "Needs Further Investigation"],
        ].map(([value, label]) => (
          <button
            type="button"
            key={value}
            className={`icd-pill ${form.result === value ? "icd-pill-active" : ""}`}
            onClick={() => setForm({ ...form, result: value })}
          >
            {label}
          </button>
        ))}
      </div>
      <textarea
        rows={2}
        placeholder="Police notes"
        value={form.notes}
        onChange={(e) => setForm({ ...form, notes: e.target.value })}
      />
      <button className="icd-primary-btn" onClick={submit} disabled={saving}>
        {saving ? "Saving..." : "Save Verification"}
      </button>
    </div>
  );
}

function ResolveForm({ caseItem, onDone }) {
  const [form, setForm] = useState({
    summary: "",
    actionTaken: "",
    suspectArrested: false,
    evidenceCollected: false,
    firRegistered: false,
    citizenSafe: true,
    additionalNotes: "",
    officerSignature: "",
  });
  const [photos, setPhotos] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [firDocument, setFirDocument] = useState(null);
  const [saving, setSaving] = useState(false);

  const toggle = (field) => setForm((f) => ({ ...f, [field]: !f[field] }));

  const submit = async () => {
    if (!form.summary.trim() || !form.actionTaken.trim() || !form.officerSignature.trim()) {
      toast.error("Resolution summary, action taken, and officer signature are required");
      return;
    }
    setSaving(true);
    try {
      await resolveIntelligenceCase(caseItem._id, { ...form, photos, documents, firDocument });
      toast.success("Case resolved");
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to submit resolution");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="icd-action-box">
      <h4>Submit Resolution</h4>
      <textarea rows={2} placeholder="Resolution summary" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
      <textarea rows={2} placeholder="Action taken" value={form.actionTaken} onChange={(e) => setForm({ ...form, actionTaken: e.target.value })} />

      <div className="icd-toggle-row">
        {[
          ["suspectArrested", "Suspect Arrested?"],
          ["evidenceCollected", "Evidence Collected?"],
          ["firRegistered", "FIR Registered?"],
          ["citizenSafe", "Citizen Safe?"],
        ].map(([field, label]) => (
          <label key={field} className="icd-toggle">
            <input type="checkbox" checked={form[field]} onChange={() => toggle(field)} />
            {label}
          </label>
        ))}
      </div>

      <textarea
        rows={2}
        placeholder="Additional notes"
        value={form.additionalNotes}
        onChange={(e) => setForm({ ...form, additionalNotes: e.target.value })}
      />

      <div className="icd-form-grid">
        <label className="icd-file-label">
          Resolution Photos
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={async (e) => setPhotos(await Promise.all(Array.from(e.target.files).map(resizeImageToBase64)))}
          />
        </label>
        <label className="icd-file-label">
          Documents
          <input
            type="file"
            multiple
            onChange={async (e) => setDocuments(await Promise.all(Array.from(e.target.files).map(readFileAsBase64)))}
          />
        </label>
        <label className="icd-file-label">
          FIR Upload
          <input type="file" onChange={async (e) => e.target.files[0] && setFirDocument(await readFileAsBase64(e.target.files[0]))} />
        </label>
      </div>

      <input
        placeholder="Officer signature (type your full name)"
        value={form.officerSignature}
        onChange={(e) => setForm({ ...form, officerSignature: e.target.value })}
      />

      <button className="icd-primary-btn" onClick={submit} disabled={saving}>
        {saving ? "Submitting..." : "Submit Resolution"}
      </button>
    </div>
  );
}

function CaseDetail({ caseItem, officers, currentUserId, onChanged }) {
  const isMine = caseItem.assignedOfficer?._id === currentUserId;
  const [assigningTo, setAssigningTo] = useState("");

  const handleAssign = async (officerId) => {
    try {
      await assignIntelligenceCase(caseItem._id, officerId || undefined);
      toast.success("Officer assigned");
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to assign officer");
    }
  };

  const handleAdvance = async (status) => {
    try {
      await updateIntelligenceCaseStatus(caseItem._id, status);
      toast.success("Status updated");
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to update status");
    }
  };

  const handleReject = async () => {
    const reason = window.prompt("Reason for closing without action:") || "";
    try {
      await rejectIntelligenceCase(caseItem._id, reason);
      toast.success("Case closed");
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to close case");
    }
  };

  return (
    <div className="icd-detail">
      <p>{caseItem.description}</p>

      {caseItem.lat != null && (
        <div className="icd-detail-map">
          <LeafletMap center={{ lat: caseItem.lat, lng: caseItem.lng }} height={200} markers={[{ id: "c", lat: caseItem.lat, lng: caseItem.lng, label: caseItem.title }]} />
        </div>
      )}

      {(caseItem.photos?.length > 0 || caseItem.videos?.length > 0 || caseItem.audio?.length > 0) && (
        <div className="icd-evidence">
          {caseItem.photos?.map((p, i) => <img key={i} src={p} alt="evidence" />)}
          {caseItem.videos?.map((v, i) => <video key={i} src={v} controls />)}
          {caseItem.audio?.map((a, i) => <audio key={i} src={a} controls />)}
        </div>
      )}

      {caseItem.citizen?.phone && (
        <a className="icd-call-btn" href={`tel:${caseItem.citizen.phone}`}>
          📞 Call Citizen ({caseItem.citizen.phone})
        </a>
      )}

      {!caseItem.assignedOfficer && (
        <div className="icd-action-box">
          <h4>Assign Officer</h4>
          <div className="icd-form-grid">
            <select value={assigningTo} onChange={(e) => setAssigningTo(e.target.value)}>
              <option value="">-- Select officer --</option>
              {officers.map((o) => (
                <option key={o._id} value={o._id}>
                  {o.name}
                </option>
              ))}
            </select>
            <button className="icd-primary-btn" onClick={() => handleAssign(assigningTo)}>
              Assign
            </button>
          </div>
          <button className="icd-secondary-btn" onClick={() => handleAssign(currentUserId)}>
            Assign to Me
          </button>
        </div>
      )}

      {caseItem.assignedOfficer && isMine && caseItem.status === "under_review" && <VerifyForm caseItem={caseItem} onDone={onChanged} />}

      {caseItem.assignedOfficer && isMine && caseItem.status === "citizen_verified" && (
        <div className="icd-action-box">
          <button className="icd-primary-btn" onClick={() => handleAdvance("investigation_started")}>
            Start Investigation
          </button>
        </div>
      )}

      {caseItem.assignedOfficer && isMine && caseItem.status === "investigation_started" && (
        <div className="icd-action-box">
          <button className="icd-primary-btn" onClick={() => handleAdvance("action_taken")}>
            Mark Action Taken
          </button>
        </div>
      )}

      {caseItem.assignedOfficer && isMine && caseItem.status === "action_taken" && <ResolveForm caseItem={caseItem} onDone={onChanged} />}

      {caseItem.assignedOfficer && isMine && !["resolved", "rejected"].includes(caseItem.status) && (
        <button className="icd-reject-btn" onClick={handleReject}>
          Close Without Action
        </button>
      )}

      {caseItem.status === "resolved" && caseItem.resolution && (() => {
        const responseMinutes = caseItem.assignedAt
          ? (new Date(caseItem.assignedAt) - new Date(caseItem.createdAt)) / 60000
          : null;
        const resolutionMinutes = caseItem.resolution.resolvedAt
          ? (new Date(caseItem.resolution.resolvedAt) - new Date(caseItem.createdAt)) / 60000
          : null;
        return (
          <div className="icd-resolution-summary">
            <h4>Resolution</h4>
            <p>{caseItem.resolution.summary}</p>
            <p className="icd-muted">Action: {caseItem.resolution.actionTaken}</p>
            <p className="icd-muted">
              Response Time: {formatMinutes(responseMinutes)} · Resolution Time: {formatMinutes(resolutionMinutes)}
            </p>
            {caseItem.feedback?.submittedAt && (
              <p className="icd-muted">Citizen rating: {caseItem.feedback.satisfactionRating}/5 - "{caseItem.feedback.comments}"</p>
            )}
          </div>
        );
      })()}
    </div>
  );
}

function IntelligenceCaseDashboard() {
  const { user } = useAuth();
  const [cases, setCases] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  const refresh = () => {
    getIntelligenceCases(statusFilter ? { status: statusFilter } : undefined)
      .then(setCases)
      .catch(() => toast.error("Failed to load cases"));
  };

  useEffect(() => {
    refresh();
    getOfficersList().then(setOfficers).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    socket.on("intelligence-case:new", refresh);
    socket.on("intelligence-case:updated", refresh);
    return () => {
      socket.off("intelligence-case:new", refresh);
      socket.off("intelligence-case:updated", refresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  return (
    <DashboardLayout>
      <div className="icd-page">
        <h1>🕵️ Criminal Intelligence Dashboard</h1>
        <p>Every citizen tip, from submission through resolution and feedback.</p>

        <div className="icd-filters">
          {STATUS_FILTERS.map((s) => (
            <button key={s || "all"} className={`icd-filter-pill ${statusFilter === s ? "icd-filter-active" : ""}`} onClick={() => setStatusFilter(s)}>
              {s ? s.replace(/_/g, " ") : "All"}
            </button>
          ))}
        </div>

        <div className="icd-panel">
          <table>
            <thead>
              <tr>
                <th>Case ID</th>
                <th>Citizen</th>
                <th>Type</th>
                <th>Priority</th>
                <th>AI Confidence</th>
                <th>Trust</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cases.length ? (
                cases.map((c) => (
                  <Fragment key={c._id}>
                    <tr>
                      <td>{c.caseId}</td>
                      <td>{c.isAnonymous ? "Anonymous" : c.citizen?.name || "Unknown"}</td>
                      <td>{c.incidentType.replace(/_/g, " ")}</td>
                      <td>
                        <span className={`icd-priority icd-priority-${c.priority}`}>{c.priority}</span>
                      </td>
                      <td>{c.aiConfidence != null ? `${c.aiConfidence}%` : "—"}</td>
                      <td>{c.trustScoreAtSubmission ?? "—"}</td>
                      <td>
                        <span className={`icd-status icd-status-${c.status}`}>{c.status.replace(/_/g, " ")}</span>
                      </td>
                      <td>
                        <button className="icd-view-btn" onClick={() => setExpandedId(expandedId === c._id ? null : c._id)}>
                          {expandedId === c._id ? "Hide" : "View Details"}
                        </button>
                      </td>
                    </tr>
                    {expandedId === c._id && (
                      <tr>
                        <td colSpan={8}>
                          <CaseDetail caseItem={c} officers={officers} currentUserId={user?.id} onChanged={refresh} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))
              ) : (
                <tr>
                  <td colSpan={8}>No cases match this filter.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default IntelligenceCaseDashboard;
