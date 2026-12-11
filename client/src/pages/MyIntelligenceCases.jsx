import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import { getMyIntelligenceCases, submitIntelligenceCaseFeedback } from "../services/intelligenceCaseService";
import { getSocket } from "../services/socket";
import "./MyIntelligenceCases.css";

const TIMELINE_STEPS = [
  { status: "new", label: "Report Submitted" },
  { status: "under_review", label: "Police Accepted" },
  { status: "citizen_verified", label: "Citizen Verified by Phone" },
  { status: "investigation_started", label: "Investigation Started" },
  { status: "action_taken", label: "Action Taken" },
  { status: "resolved", label: "Case Resolved" },
];

const STATUS_ORDER = TIMELINE_STEPS.map((s) => s.status);

const StarInput = ({ value, onChange }) => (
  <div className="mic-stars">
    {[1, 2, 3, 4, 5].map((n) => (
      <button type="button" key={n} className={n <= value ? "mic-star mic-star-filled" : "mic-star"} onClick={() => onChange(n)}>
        ★
      </button>
    ))}
  </div>
);

function CaseTimeline({ caseItem }) {
  if (caseItem.status === "rejected") {
    return (
      <div className="mic-rejected-banner">
        This case was closed without further action.
        {caseItem.rejection?.reason && <p>Reason: {caseItem.rejection.reason}</p>}
      </div>
    );
  }

  const currentIndex = STATUS_ORDER.indexOf(caseItem.status);
  const feedbackDone = !!caseItem.feedback?.submittedAt;

  return (
    <div className="mic-timeline">
      {TIMELINE_STEPS.map((step, index) => (
        <div key={step.status} className={`mic-timeline-step ${index <= currentIndex ? "mic-step-done" : ""}`}>
          <span className="mic-timeline-dot" />
          {step.label}
        </div>
      ))}
      <div className={`mic-timeline-step ${feedbackDone ? "mic-step-done" : ""}`}>
        <span className="mic-timeline-dot" />
        Feedback Submitted
      </div>
    </div>
  );
}

function FeedbackForm({ caseItem, onSubmitted }) {
  const [form, setForm] = useState({
    satisfactionRating: 0,
    responseSpeedRating: 0,
    issueResolved: "",
    officerBehaviorRating: 0,
    wouldReportAgain: null,
    comments: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.satisfactionRating || !form.issueResolved || form.wouldReportAgain === null) {
      toast.error("Please answer all the required questions");
      return;
    }
    setSubmitting(true);
    try {
      await submitIntelligenceCaseFeedback(caseItem._id, form);
      toast.success("Thank you for your feedback!");
      onSubmitted();
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to submit feedback");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="mic-feedback-form" onSubmit={handleSubmit}>
      <h4>Rate the police response</h4>

      <label>How satisfied are you?</label>
      <StarInput value={form.satisfactionRating} onChange={(v) => setForm({ ...form, satisfactionRating: v })} />

      <label>How quickly did police respond?</label>
      <StarInput value={form.responseSpeedRating} onChange={(v) => setForm({ ...form, responseSpeedRating: v })} />

      <label>Was your issue resolved?</label>
      <div className="mic-pill-row">
        {["yes", "partially", "no"].map((v) => (
          <button
            type="button"
            key={v}
            className={`mic-pill ${form.issueResolved === v ? "mic-pill-active" : ""}`}
            onClick={() => setForm({ ...form, issueResolved: v })}
          >
            {v}
          </button>
        ))}
      </div>

      <label>Officer Behaviour</label>
      <StarInput value={form.officerBehaviorRating} onChange={(v) => setForm({ ...form, officerBehaviorRating: v })} />

      <label>Would you report again using Guardian AI?</label>
      <div className="mic-pill-row">
        {[
          { v: true, label: "Yes" },
          { v: false, label: "No" },
        ].map((o) => (
          <button
            type="button"
            key={o.label}
            className={`mic-pill ${form.wouldReportAgain === o.v ? "mic-pill-active" : ""}`}
            onClick={() => setForm({ ...form, wouldReportAgain: o.v })}
          >
            {o.label}
          </button>
        ))}
      </div>

      <label>Comments</label>
      <textarea rows={3} value={form.comments} onChange={(e) => setForm({ ...form, comments: e.target.value })} />

      <button className="mic-submit-btn" type="submit" disabled={submitting}>
        {submitting ? "Submitting..." : "Submit Feedback"}
      </button>
    </form>
  );
}

function MyIntelligenceCases() {
  const [cases, setCases] = useState([]);

  const refresh = () => {
    getMyIntelligenceCases().then(setCases).catch(() => toast.error("Failed to load your reports"));
  };

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    socket.on("notification:new", refresh);
    return () => socket.off("notification:new", refresh);
  }, []);

  return (
    <DashboardLayout>
      <div className="mic-page">
        <h1>📁 My Criminal Intelligence Reports</h1>
        <p>Track every report you've submitted, from acceptance through resolution.</p>

        {cases.length ? (
          cases.map((c) => (
            <div className="mic-card" key={c._id}>
              <div className="mic-card-header">
                <div>
                  <h3>{c.title}</h3>
                  <span className="mic-case-id">
                    {c.caseId} · {c.incidentType.replace(/_/g, " ")}
                  </span>
                </div>
                <span className={`mic-status-badge mic-status-${c.status}`}>{c.status.replace(/_/g, " ")}</span>
              </div>

              <p className="mic-description">{c.description}</p>
              {c.assignedOfficer && <p className="mic-officer">Handled by Officer {c.assignedOfficer.name}</p>}

              <CaseTimeline caseItem={c} />

              {c.status === "resolved" && !c.feedback?.submittedAt && (
                <FeedbackForm caseItem={c} onSubmitted={refresh} />
              )}
              {c.feedback?.submittedAt && (
                <p className="mic-feedback-done">✓ You rated this response {c.feedback.satisfactionRating}/5</p>
              )}
            </div>
          ))
        ) : (
          <div className="mic-card">
            <p>You haven't submitted any criminal intelligence reports yet.</p>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default MyIntelligenceCases;
