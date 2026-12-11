import { useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import LeafletMap from "../components/maps/LeafletMap";
import { useLocation } from "../hooks/useLocation";
import { resizeImageToBase64, readFileAsBase64 } from "../utils/image";
import { createIntelligenceCase } from "../services/intelligenceCaseService";
import "./ReportIntelligence.css";

const INCIDENT_TYPES = [
  { value: "suspicious_person", label: "Suspicious Person" },
  { value: "drug_activity", label: "Drug Activity" },
  { value: "human_trafficking", label: "Human Trafficking" },
  { value: "illegal_weapons", label: "Illegal Weapons" },
  { value: "theft", label: "Theft" },
  { value: "robbery", label: "Robbery" },
  { value: "assault", label: "Assault" },
  { value: "missing_person_info", label: "Missing Person Information" },
  { value: "illegal_activities", label: "Illegal Activities" },
  { value: "terrorism_related", label: "Terrorism Related Information" },
  { value: "other", label: "Other Criminal Intelligence" },
];

const EMPTY_FORM = { incidentType: "suspicious_person", title: "", description: "", occurredAt: "", isAnonymous: false };

function ReportIntelligence() {
  const navigate = useNavigate();
  const { location, error } = useLocation({ watch: true });
  const [form, setForm] = useState(EMPTY_FORM);
  const [photos, setPhotos] = useState([]);
  const [videos, setVideos] = useState([]);
  const [audio, setAudio] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const addFiles = async (fileList, reader, setter) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    try {
      const encoded = await Promise.all(files.map(reader));
      setter((prev) => [...prev, ...encoded]);
    } catch {
      toast.error("Failed to read one or more files");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.description.trim()) {
      toast.error("Title and description are required");
      return;
    }
    setSubmitting(true);
    try {
      const result = await createIntelligenceCase({
        ...form,
        lat: location?.lat,
        lng: location?.lng,
        occurredAt: form.occurredAt || undefined,
        photos,
        videos,
        audio,
      });
      toast.success(`Report submitted - Case ${result.caseId}`);
      navigate("/my-cases");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to submit report");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="report-intel-page">
        <h1>🕵️ Report Criminal Intelligence</h1>
        <p>{error ? error : "Share what you know. Police will review, verify, and investigate every report."}</p>

        <form className="report-intel-card" onSubmit={handleSubmit}>
          <div className="report-intel-grid">
            <div className="report-intel-field">
              <label>Type of Information</label>
              <select value={form.incidentType} onChange={(e) => setForm({ ...form, incidentType: e.target.value })}>
                {INCIDENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="report-intel-field">
              <label>Time it happened (optional)</label>
              <input
                type="datetime-local"
                value={form.occurredAt}
                onChange={(e) => setForm({ ...form, occurredAt: e.target.value })}
              />
            </div>
          </div>

          <div className="report-intel-field">
            <label>Title</label>
            <input
              placeholder="Short summary, e.g. 'Suspicious vehicle near school gate'"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
          </div>

          <div className="report-intel-field">
            <label>Description</label>
            <textarea
              rows={4}
              placeholder="What did you see or hear? Include as much detail as possible."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
            />
          </div>

          <label className="report-intel-checkbox">
            <input
              type="checkbox"
              checked={form.isAnonymous}
              onChange={(e) => setForm({ ...form, isAnonymous: e.target.checked })}
            />
            Submit anonymously (your identity is hidden from officers)
          </label>

          <div className="report-intel-map">
            <LeafletMap center={location} height={280} markers={location ? [{ id: "me", ...location, label: "Reported location" }] : []} />
          </div>

          <div className="report-intel-grid">
            <label className="report-intel-upload">
              <span>📷 Photos</span>
              <input type="file" accept="image/*" multiple onChange={(e) => addFiles(e.target.files, resizeImageToBase64, setPhotos)} />
              <small>{photos.length} attached</small>
            </label>
            <label className="report-intel-upload">
              <span>🎥 Videos</span>
              <input type="file" accept="video/*" multiple onChange={(e) => addFiles(e.target.files, readFileAsBase64, setVideos)} />
              <small>{videos.length} attached</small>
            </label>
            <label className="report-intel-upload">
              <span>🎙️ Audio</span>
              <input type="file" accept="audio/*" multiple onChange={(e) => addFiles(e.target.files, readFileAsBase64, setAudio)} />
              <small>{audio.length} attached</small>
            </label>
          </div>

          <button className="report-intel-submit" type="submit" disabled={submitting}>
            {submitting ? "Submitting..." : "Submit Report"}
          </button>
        </form>
      </div>
    </DashboardLayout>
  );
}

export default ReportIntelligence;
