import { createContext, useContext, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "./AuthContext";
import { detectVoiceDistress } from "../services/aiService";
import { triggerSOS } from "../services/sosService";

const VoiceSOSContext = createContext();

const STORAGE_KEY = "voiceSosEnabled";
const CHUNK_MS = 3000;
const COOLDOWN_MS = 15000;
const FAILURE_TOAST_THRESHOLD = 3;

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation not supported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      reject,
      { enableHighAccuracy: true }
    );
  });
}

// Mounted once at the app root. For the lifetime of a logged-in citizen
// session it listens continuously for their registered SOS trigger phrase
// and fires an alert the moment it's heard - no manual "start" step, no
// button to press. Citizens can still switch it off from the SOS page.
//
// Each mic chunk is a fully stopped, self-contained recording (required for
// the AI service to decode it), but the NEXT chunk starts recording the
// instant the previous one stops - detection of that chunk runs concurrently
// in the background - so there's no dead-air gap where speech goes uncaptured
// while waiting on the network/Whisper round trip.
function VoiceSOSProvider({ children }) {
  const { user } = useAuth();
  const [enabled, setEnabledState] = useState(() => localStorage.getItem(STORAGE_KEY) !== "false");
  const [status, setStatus] = useState("idle");
  const [retryToken, setRetryToken] = useState(0);
  const streamRef = useRef(null);
  const recorderRef = useRef(null);

  const isCitizen = user?.role === "citizen";
  const active = isCitizen && enabled;

  const setEnabled = (value) => {
    localStorage.setItem(STORAGE_KEY, value ? "true" : "false");
    setEnabledState(value);
  };

  const retry = () => setRetryToken((t) => t + 1);

  useEffect(() => {
    if (!active) {
      setStatus("idle");
      return;
    }

    let cancelled = false;
    let lastTriggerAt = 0;
    let consecutiveFailures = 0;
    let failureToastShown = false;

    const processChunk = async (blob) => {
      if (Date.now() - lastTriggerAt < COOLDOWN_MS) return;

      try {
        const file = new File([blob], "chunk.webm", { type: blob.type || "audio/webm" });
        const result = await detectVoiceDistress(file, user.sosPhrase);
        consecutiveFailures = 0;
        failureToastShown = false;

        if (result.distress_detected) {
          lastTriggerAt = Date.now();
          setStatus(`triggered:${result.matched_keyword}`);

          const location = await getCurrentPosition().catch(() => null);
          if (location) {
            await triggerSOS({
              lat: location.lat,
              lng: location.lng,
              message: `Voice SOS triggered: "${result.matched_keyword}" detected`,
            });
            toast.success(`Voice SOS sent — heard "${result.matched_keyword}"`);
          } else {
            toast.error("Voice trigger heard, but couldn't get your location — SOS not sent");
          }

          setTimeout(() => {
            if (!cancelled) setStatus("listening");
          }, COOLDOWN_MS);
        }
      } catch {
        consecutiveFailures += 1;
        if (consecutiveFailures >= FAILURE_TOAST_THRESHOLD && !failureToastShown) {
          failureToastShown = true;
          toast.error("Voice SOS can't reach the AI detection service — is it running?");
        }
      }
    };

    const recordOneChunk = () => {
      if (cancelled || !streamRef.current) return;

      let recorder;
      try {
        recorder = new MediaRecorder(streamRef.current);
      } catch {
        setStatus("blocked");
        return;
      }

      const chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        processChunk(blob); // fire-and-forget - don't block the next recording on this
        recordOneChunk(); // start capturing again immediately, no gap
      };
      recorder.onerror = () => setStatus("blocked");

      recorderRef.current = recorder;
      recorder.start();
      setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, CHUNK_MS);
    };

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setStatus("listening");
        recordOneChunk();
      })
      .catch(() => setStatus("blocked"));

    return () => {
      cancelled = true;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      recorderRef.current = null;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [active, user?.sosPhrase, retryToken]);

  return (
    <VoiceSOSContext.Provider value={{ enabled, setEnabled, status, supported: isCitizen, retry }}>
      {children}
    </VoiceSOSContext.Provider>
  );
}

function useVoiceSOS() {
  return useContext(VoiceSOSContext);
}

export { VoiceSOSProvider, useVoiceSOS };
