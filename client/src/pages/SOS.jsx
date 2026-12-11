import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import SOSButton from "../components/sos/SOSButton";
import { getContacts } from "../services/contactService";
import { getMySOS, cancelSOS } from "../services/sosService";
import { useLocation } from "../hooks/useLocation";
import { getSocket } from "../services/socket";
import { useAuth } from "../context/AuthContext";
import { useVoiceSOS } from "../context/VoiceSOSContext";
import { useShakeSOS } from "../context/ShakeSOSContext";
import "./SOS.css";
import "./SafetyFeatures.css";

function SOS() {
  const { user, updateProfile } = useAuth();
  const { enabled, setEnabled, status, retry } = useVoiceSOS();
  const {
    enabled: shakeEnabled,
    setEnabled: setShakeEnabled,
    status: shakeStatus,
    supported: shakeSupported,
    retry: shakeRetry,
  } = useShakeSOS();
  const { location } = useLocation({ watch: true });
  const [contactCount, setContactCount] = useState(0);
  const [history, setHistory] = useState([]);
  const [activeAlertId, setActiveAlertId] = useState(null);
  const [phraseInput, setPhraseInput] = useState(user?.sosPhrase || "help me");
  const [savingPhrase, setSavingPhrase] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    getContacts().then((c) => setContactCount(c.length)).catch(() => {});
    getMySOS()
      .then((alerts) => {
        setHistory(alerts);
        const active = alerts.find((a) => a.status === "active");
        if (active) setActiveAlertId(active._id);
      })
      .catch(() => {});
  }, []);

  // Police mark the alert resolved once they've responded - stop streaming
  // location at that point instead of forever.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onAck = ({ id }) => {
      setActiveAlertId((current) => (current === id ? null : current));
    };

    socket.on("sos:ack", onAck);
    return () => socket.off("sos:ack", onAck);
  }, []);

  // Stream live position to police for as long as this alert stays active.
  useEffect(() => {
    if (!activeAlertId || !location) return;
    getSocket()?.emit("sos:location", { lat: location.lat, lng: location.lng });
  }, [activeAlertId, location]);

  const handleSent = (alert) => {
    setHistory((prev) => [alert, ...prev]);
    setActiveAlertId(alert._id);
  };

  const handleCancel = async () => {
    if (!activeAlertId) return;
    setCancelling(true);
    try {
      await cancelSOS(activeAlertId);
      setActiveAlertId(null);
      toast.success("SOS cancelled");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to cancel SOS");
    } finally {
      setCancelling(false);
    }
  };

  const handleSavePhrase = async () => {
    if (!phraseInput.trim()) {
      toast.error("Trigger phrase can't be empty");
      return;
    }
    setSavingPhrase(true);
    try {
      await updateProfile({ sosPhrase: phraseInput.trim() });
      toast.success("Voice SOS trigger phrase saved");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to save trigger phrase");
    } finally {
      setSavingPhrase(false);
    }
  };

  const voiceStatusText = () => {
    if (!enabled) return "Voice SOS is off.";
    if (status === "blocked") return "Microphone permission is blocked — allow mic access, then retry.";
    if (status?.startsWith("triggered:")) return `Heard "${status.slice(10)}" — sending SOS...`;
    if (status === "listening") return `Listening for "${user?.sosPhrase || "help me"}"...`;
    return "Starting...";
  };

  const shakeStatusText = () => {
    if (!shakeSupported) return "Shake SOS isn't supported on this device.";
    if (!shakeEnabled) return "Shake SOS is off.";
    if (shakeStatus === "blocked") return "Motion permission was denied — allow motion access, then retry.";
    if (shakeStatus?.startsWith("countdown:")) {
      return `Sending SOS in ${shakeStatus.slice(10)}s — tap Cancel on the toast to stop it.`;
    }
    if (shakeStatus === "triggered") return "Shake detected — sending SOS...";
    if (shakeStatus === "listening") return "Listening for a shake...";
    return "Starting...";
  };

  return (
    <DashboardLayout>
      <div className="sos-page">
        <div className="sos-header">
          <h1>🚨 Emergency SOS</h1>
          <p>Press the button below to instantly alert police and your emergency contacts with your live location.</p>
        </div>

        <div className="sos-card">
          <SOSButton onSent={handleSent} />

          {activeAlertId && (
            <button
              className="safety-btn"
              style={{ marginTop: "15px" }}
              onClick={handleCancel}
              disabled={cancelling}
            >
              {cancelling ? "Cancelling..." : "Cancel SOS (pressed by accident)"}
            </button>
          )}

          <div className="emergency-info">
            <div className="info-box">
              <h3>Location</h3>
              <p>{location ? "GPS Locked" : "Locating..."}</p>
            </div>

            <div className="info-box">
              <h3>Emergency Contacts</h3>
              <p>{contactCount} Saved</p>
            </div>

            <div className="info-box">
              <h3>Alerts Sent</h3>
              <p>{history.length} Total</p>
            </div>
          </div>
        </div>

        <div className="sos-card">
          <h2>🎙️ Voice SOS</h2>
          <p style={{ color: "#64748B", marginBottom: "20px" }}>
            Register a phrase you can say out loud in a dangerous situation. Voice SOS runs automatically in the
            background the whole time you're logged in — no button to press. The moment it hears your phrase, it
            sends the same alert as the SOS button, straight to police, with your live location.
          </p>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center", marginBottom: "20px" }}>
            <input
              className="safety-input"
              style={{ flex: 1, minWidth: "200px" }}
              placeholder='e.g. "help me"'
              value={phraseInput}
              onChange={(e) => setPhraseInput(e.target.value)}
            />
            <button className="safety-btn" onClick={handleSavePhrase} disabled={savingPhrase}>
              {savingPhrase ? "Saving..." : "Save Phrase"}
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "12px" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              Voice SOS enabled
            </label>
            {status === "blocked" && (
              <button className="safety-btn" onClick={retry}>
                Retry mic access
              </button>
            )}
          </div>

          <p
            style={{
              marginTop: "12px",
              textAlign: "center",
              fontWeight: 600,
              color: status?.startsWith("triggered:") ? "#EF4444" : "#64748B",
            }}
          >
            {voiceStatusText()}
          </p>
        </div>

        <div className="sos-card">
          <h2>📳 Shake SOS</h2>
          <p style={{ color: "#64748B", marginBottom: "20px" }}>
            Turn this on and a firm shake of your phone will trigger an emergency alert — no need to unlock
            your screen or find the SOS button. To prevent accidental triggers (e.g. from a fall, exercise,
            or your phone jostling in a bag), a shake starts a <strong>3-second countdown</strong> with a
            toast and a vibration — tap Cancel if it wasn't intentional. If not cancelled, it sends the same
            alert as the SOS button, straight to police, with your live location.
          </p>

          {!shakeSupported ? (
            <p style={{ textAlign: "center", color: "#64748B" }}>
              This device or browser doesn't report motion data, so Shake SOS can't be used here.
            </p>
          ) : (
            <>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "12px" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={shakeEnabled}
                    onChange={(e) => setShakeEnabled(e.target.checked)}
                  />
                  Shake SOS enabled
                </label>
                {shakeStatus === "blocked" && (
                  <button className="safety-btn" onClick={shakeRetry}>
                    Retry motion access
                  </button>
                )}
              </div>

              <p
                style={{
                  marginTop: "12px",
                  textAlign: "center",
                  fontWeight: 600,
                  color:
                    shakeStatus?.startsWith("countdown:") || shakeStatus === "triggered" ? "#EF4444" : "#64748B",
                }}
              >
                {shakeStatusText()}
              </p>
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export default SOS;
