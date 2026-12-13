import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import { detectWeapon, detectVoiceDistress, sendChatMessage, getAiStatus } from "../services/aiService";
import { triggerSOS } from "../services/sosService";
import { getSOSLocation } from "../services/locationService";
import { showSOSStatus } from "../utils/sosFeedback";
import { useLocation } from "../hooks/useLocation";
import "./AI.css";

function AI() {
  const { location } = useLocation();
  const [imagePreview, setImagePreview] = useState(null);
  const [weaponResult, setWeaponResult] = useState(null);
  const [weaponLoading, setWeaponLoading] = useState(false);

  const [voiceResult, setVoiceResult] = useState(null);
  const [voiceLoading, setVoiceLoading] = useState(false);

  const [chatConfigured, setChatConfigured] = useState(true);
  const [chatMessages, setChatMessages] = useState([
    { role: "assistant", content: "Hi, I'm the Guardian AI Safety Assistant. Ask me anything about using the app or staying safe." },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);
  const chatBoxRef = useRef(null);

  useEffect(() => {
    getAiStatus()
      .then((s) => setChatConfigured(s.configured))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (chatBoxRef.current) {
      chatBoxRef.current.scrollTop = chatBoxRef.current.scrollHeight;
    }
  }, [chatMessages]);

  const handleSendChat = async (e) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatSending) return;

    const nextMessages = [...chatMessages, { role: "user", content: text }];
    setChatMessages(nextMessages);
    setChatInput("");
    setChatSending(true);

    try {
      const { reply } = await sendChatMessage(nextMessages);
      setChatMessages((prev) => [...prev, { role: "assistant", content: reply }]);
    } catch (err) {
      const message = err.response?.data?.message || "Failed to reach the AI assistant";
      toast.error(message);
      setChatMessages((prev) => prev.slice(0, -1));
      setChatInput(text);
    } finally {
      setChatSending(false);
    }
  };

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImagePreview(URL.createObjectURL(file));
    setWeaponResult(null);
    setWeaponLoading(true);
    try {
      const result = await detectWeapon(file);
      setWeaponResult(result);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Weapon detection failed — is the AI service running?");
    } finally {
      setWeaponLoading(false);
    }
  };

  const handleAudioChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setVoiceResult(null);
    setVoiceLoading(true);
    try {
      const result = await detectVoiceDistress(file);
      setVoiceResult(result);
      if (result.distress_detected) {
        toast("⚠️ Distress detected in audio", { icon: "🚨" });
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || "Voice analysis failed — is the AI service running?");
    } finally {
      setVoiceLoading(false);
    }
  };

  const handleAutoSOS = async () => {
    try {
      const loc = await getSOSLocation();
      if (!loc) {
        toast.error("Location not available");
        return;
      }
      const alert = await triggerSOS({ ...loc, message: "AI voice-distress auto SOS" });
      showSOSStatus(alert);
    } catch {
      toast.error("Failed to send SOS");
    }
  };

  return (
    <DashboardLayout>
      <div className="ai-page">
        <div className="ai-header">
          <h1>🤖 AI Detection</h1>
          <p>
            Real model inference — YOLOv8 object detection (flagging knife/scissors as weapon-relevant; COCO
            has no gun/fire class, so a custom-trained model would be needed for those) and Whisper speech-to-text
            keyword matching for voice distress.
          </p>
        </div>

        <div className="ai-card" style={{ marginBottom: "25px" }}>
          <h2>Safety Assistant</h2>
          <p>Ask questions about using the app or general safety advice.</p>

          {!chatConfigured && (
            <p style={{ color: "#EF4444", marginTop: "10px" }}>
              The AI assistant isn't configured yet — an admin needs to set ANTHROPIC_API_KEY on the server.
            </p>
          )}

          <div className="chat-box" ref={chatBoxRef}>
            {chatMessages.map((m, i) => (
              <div
                key={i}
                style={{
                  marginBottom: "12px",
                  textAlign: m.role === "user" ? "right" : "left",
                }}
              >
                <span
                  style={{
                    display: "inline-block",
                    padding: "10px 14px",
                    borderRadius: "12px",
                    maxWidth: "80%",
                    background: m.role === "user" ? "#2563EB" : "#E2E8F0",
                    color: m.role === "user" ? "white" : "#0F172A",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {m.content}
                </span>
              </div>
            ))}
            {chatSending && <p style={{ color: "#94A3B8" }}>Thinking...</p>}
          </div>

          <form className="chat-input" onSubmit={handleSendChat}>
            <input
              type="text"
              placeholder={chatConfigured ? "Ask the safety assistant..." : "AI assistant not configured"}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={!chatConfigured || chatSending}
            />
            <button type="submit" disabled={!chatConfigured || chatSending}>
              Send
            </button>
          </form>
        </div>

        <div className="ai-grid">
          <div className="ai-card">
            <h2>Weapon Detection</h2>
            <p>Upload an image to run real YOLOv8-nano object detection.</p>

            <input type="file" accept="image/*" onChange={handleImageChange} style={{ marginTop: "15px" }} />

            {imagePreview && (
              <img src={imagePreview} alt="preview" style={{ maxWidth: "100%", marginTop: "15px", borderRadius: "12px" }} />
            )}

            {weaponLoading && <p style={{ marginTop: "15px" }}>Running detection...</p>}

            {weaponResult && (
              <div style={{ marginTop: "15px" }}>
                <p style={{ fontWeight: 600, color: weaponResult.weapon_detected ? "#EF4444" : "#10B981" }}>
                  {weaponResult.weapon_detected
                    ? `⚠️ Weapon-relevant object detected: ${weaponResult.weapon_labels.join(", ")}`
                    : "No weapon-relevant objects detected"}
                </p>
                <ul>
                  {weaponResult.detections.map((d, i) => (
                    <li key={i}>{d.label} — {(d.confidence * 100).toFixed(1)}%</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="ai-card">
            <h2>Voice Distress</h2>
            <p>Upload an audio clip to transcribe with Whisper and check for distress keywords.</p>

            <input type="file" accept="audio/*" onChange={handleAudioChange} style={{ marginTop: "15px" }} />

            {voiceLoading && <p style={{ marginTop: "15px" }}>Transcribing...</p>}

            {voiceResult && (
              <div style={{ marginTop: "15px" }}>
                <p><strong>Transcript:</strong> {voiceResult.transcript || "(empty)"}</p>
                <p style={{ fontWeight: 600, color: voiceResult.distress_detected ? "#EF4444" : "#10B981" }}>
                  {voiceResult.distress_detected
                    ? `⚠️ Distress keyword matched: "${voiceResult.matched_keyword}"`
                    : "No distress detected"}
                </p>

                {voiceResult.distress_detected && (
                  <button className="ai-button" onClick={handleAutoSOS} style={{ marginTop: "10px" }}>
                    Trigger SOS now
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default AI;
