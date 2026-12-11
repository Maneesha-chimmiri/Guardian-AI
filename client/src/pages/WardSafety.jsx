import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import LeafletMap from "../components/maps/LeafletMap";
import { useLocation } from "../hooks/useLocation";
import { getSocket } from "../services/socket";
import { resizeImageToBase64 } from "../utils/image";
import {
  getWards,
  addWard,
  setWardSafeZone,
  updateWardLocation,
  deleteWard,
} from "../services/wardService";
import "./SafetyFeatures.css";

const DEFAULT_RADIUS = 300;

// Three concentric rings per ward, drawn largest-to-smallest so the smaller,
// safer rings paint over the larger ones: green (safe) sits inside orange
// (moderate), which sits inside red (danger). Anything past the red ring is
// implicitly "far away" - the ward's badge/marker still flags it as danger.
const ZONE_TIERS = [
  { multiplier: 2, color: "#EF4444" }, // danger
  { multiplier: 1.5, color: "#F59E0B" }, // moderate
  { multiplier: 1, color: "#22C55E" }, // safe
];

const ZONE_STATUS_META = {
  safe: { badgeClass: "safe", label: "Safe zone" },
  moderate: { badgeClass: "moderate", label: "Moderate - drifting from safe zone" },
  danger: { badgeClass: "unsafe", label: "Danger - far outside safe zone" },
};

function WardSafety() {
  const { location } = useLocation();
  const [wards, setWards] = useState([]);
  const [form, setForm] = useState({ name: "", age: "", relation: "", photo: "" });
  const [submitting, setSubmitting] = useState(false);
  const [zoneWardId, setZoneWardId] = useState("");
  const [zoneDraft, setZoneDraft] = useState(null);
  const [radius, setRadius] = useState(DEFAULT_RADIUS);
  const [savingZone, setSavingZone] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    getWards().then(setWards).catch(() => toast.error("Failed to load wards"));
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onZoneAlert = ({ name }) => {
      toast.error(`⚠️ ${name} has left their safe zone`, { duration: 6000 });
      getWards().then(setWards).catch(() => {});
    };

    socket.on("ward:zoneAlert", onZoneAlert);
    return () => socket.off("ward:zoneAlert", onZoneAlert);
  }, []);

  const handlePhoto = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const base64 = await resizeImageToBase64(file);
    setForm((f) => ({ ...f, photo: base64 }));
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await addWard(form);
      setWards((prev) => [created, ...prev]);
      setForm({ name: "", age: "", relation: "", photo: "" });
      toast.success("Ward added");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to add ward");
    } finally {
      setSubmitting(false);
    }
  };

  const handleMapClick = (lat, lng) => {
    if (!zoneWardId) {
      toast.error("Pick a ward first, then click the map to place their safe zone");
      return;
    }
    setZoneDraft({ lat, lng });
  };

  const handleSaveZone = async () => {
    if (!zoneWardId || !zoneDraft) return;
    setSavingZone(true);
    try {
      const updated = await setWardSafeZone(zoneWardId, { ...zoneDraft, radiusMeters: radius });
      setWards((prev) => prev.map((w) => (w._id === updated._id ? updated : w)));
      toast.success("Safe zone set");
      setZoneDraft(null);
    } catch {
      toast.error("Failed to set safe zone");
    } finally {
      setSavingZone(false);
    }
  };

  const handleUpdateLocation = async (wardId) => {
    if (!location) {
      toast.error("Your location isn't available yet");
      return;
    }
    setUpdatingId(wardId);
    try {
      const updated = await updateWardLocation(wardId, location);
      setWards((prev) => prev.map((w) => (w._id === updated._id ? updated : w)));
      toast.success("Location updated");
    } catch {
      toast.error("Failed to update location");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteWard(id);
      setWards((prev) => prev.filter((w) => w._id !== id));
      if (zoneWardId === id) setZoneWardId("");
      toast.success("Ward removed");
    } catch {
      toast.error("Failed to remove ward");
    }
  };

  const zoneCircles = wards
    .filter((w) => w.safeZone?.lat && w.safeZone?.lng)
    .flatMap((w) =>
      ZONE_TIERS.map((tier) => ({
        id: `${w._id}-${tier.multiplier}`,
        lat: w.safeZone.lat,
        lng: w.safeZone.lng,
        radiusMeters: w.safeZone.radiusMeters * tier.multiplier,
        color: tier.color,
        fillOpacity: 0.45,
        weight: 1,
      }))
    );

  if (zoneDraft) {
    zoneCircles.push(
      { id: "draft-danger", lat: zoneDraft.lat, lng: zoneDraft.lng, radiusMeters: radius * 2, color: "#EF4444", fillOpacity: 0.45, weight: 1 },
      { id: "draft-moderate", lat: zoneDraft.lat, lng: zoneDraft.lng, radiusMeters: radius * 1.5, color: "#F59E0B", fillOpacity: 0.45, weight: 1 },
      { id: "draft-safe", lat: zoneDraft.lat, lng: zoneDraft.lng, radiusMeters: radius, color: "#22C55E", fillOpacity: 0.45, weight: 1 }
    );
  }

  const mapMarkers = wards
    .filter((w) => w.lastLocation?.lat && w.lastLocation?.lng)
    .map((w) => ({
      id: `loc-${w._id}`,
      lat: w.lastLocation.lat,
      lng: w.lastLocation.lng,
      label: w.name,
      highlight: w.zoneStatus === "danger" || w.zoneStatus === "moderate",
    }));

  const zoneMeta = (ward) => {
    if (ward.zoneStatus) return ZONE_STATUS_META[ward.zoneStatus];
    if (ward.safeZone?.lat) return { badgeClass: "unknown", label: "Safe zone set - waiting for location" };
    return { badgeClass: "unknown", label: "No safe zone set yet" };
  };

  return (
    <DashboardLayout>
      <div className="safety-page">
        <div className="safety-header">
          <h1>👨‍👩‍👧 Family & Senior Safety</h1>
          <p>
            A <strong>ward</strong> is the person you're keeping track of - a child, an elderly parent, or anyone
            else in your care. Add them below, set a safe zone on the map, and get alerted if they wander too far.
          </p>
          <div className="zone-legend">
            <span><i style={{ background: "#22C55E" }} /> Safe zone</span>
            <span><i style={{ background: "#F59E0B" }} /> Moderate - drifting away</span>
            <span><i style={{ background: "#EF4444" }} /> Danger - far outside</span>
          </div>
        </div>

        <div className="safety-card">
          <h2>Add a Ward</h2>
          <form onSubmit={handleAdd} style={{ display: "flex", gap: "15px", flexWrap: "wrap", marginTop: "15px" }}>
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
              style={{ flex: 1 }}
              placeholder="Relation (e.g. Daughter, Mother)"
              value={form.relation}
              onChange={(e) => setForm({ ...form, relation: e.target.value })}
            />
            <input type="file" accept="image/*" onChange={handlePhoto} />
            <button className="safety-btn" type="submit" disabled={submitting}>
              {submitting ? "Adding..." : "Add Ward"}
            </button>
          </form>
        </div>

        <div className="safety-grid">
          <div className="safety-card">
            <h2>Set a Safe Zone</h2>
            <p style={{ color: "#64748B", marginBottom: "10px" }}>
              Pick a ward, choose a radius, then click the map to place their safe zone center.
            </p>
            <div style={{ display: "flex", gap: "10px", marginBottom: "15px" }}>
              <select className="safety-input" style={{ marginBottom: 0 }} value={zoneWardId} onChange={(e) => { setZoneWardId(e.target.value); setZoneDraft(null); }}>
                <option value="">Select ward...</option>
                {wards.map((w) => (
                  <option key={w._id} value={w._id}>{w.name}</option>
                ))}
              </select>
              <input
                className="safety-input"
                style={{ marginBottom: 0, width: "140px" }}
                type="number"
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
              />
              <button className="safety-btn" onClick={handleSaveZone} disabled={!zoneDraft || savingZone}>
                {savingZone ? "Saving..." : "Save Zone"}
              </button>
            </div>
            <LeafletMap center={location || { lat: 20.5937, lng: 78.9629 }} height={350} circles={zoneCircles} onMapClick={handleMapClick} markers={mapMarkers} />
          </div>

          <div className="safety-card">
            <h2>Your Wards</h2>
            {wards.length === 0 && <p style={{ color: "#64748B" }}>No wards added yet.</p>}
            {wards.map((ward) => (
              <div key={ward._id} style={{ display: "flex", gap: "15px", alignItems: "center", padding: "15px 0", borderBottom: "1px solid #eee" }}>
                {ward.photo ? (
                  <img src={ward.photo} alt={ward.name} className="safety-thumb" />
                ) : (
                  <div className="safety-thumb" style={{ background: "#E2E8F0" }} />
                )}
                <div style={{ flex: 1 }}>
                  <h3>{ward.name}</h3>
                  <p style={{ color: "#64748B", fontSize: "13px" }}>{ward.relation}{ward.age ? ` · ${ward.age} yrs` : ""}</p>
                  <span className={`safety-badge ${zoneMeta(ward).badgeClass}`}>{zoneMeta(ward).label}</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <button className="safety-btn" onClick={() => handleUpdateLocation(ward._id)} disabled={updatingId === ward._id}>
                    Update location now
                  </button>
                  <button className="safety-btn" style={{ background: "#EF4444" }} onClick={() => handleDelete(ward._id)}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default WardSafety;
