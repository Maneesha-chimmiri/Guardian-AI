import { createContext, useContext, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "./AuthContext";
import { triggerSOS } from "../services/sosService";

const ShakeSOSContext = createContext();

const STORAGE_KEY = "shakeSosEnabled";
const SAMPLE_INTERVAL_MS = 100; // throttle: process ~10 samples/sec, not the 60+ devicemotion fires
const SHAKE_THRESHOLD = 15; // m/s^2 delta between successive throttled samples
const SHAKE_WINDOW_MS = 1000; // rolling window for counting threshold-crossings
const SHAKE_COUNT_TRIGGER = 3; // need 3 crossings inside the window to count as "a shake"
const COUNTDOWN_MS = 3000;
const COOLDOWN_MS = 15000;
const COUNTDOWN_TOAST_ID = "shake-sos-countdown";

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

const motionSupported = typeof window !== "undefined" && typeof DeviceMotionEvent !== "undefined";

// Mounted once at the app root, mirroring VoiceSOSContext.jsx's always-on
// hands-free trigger pattern. Unlike voice, a detected shake doesn't fire
// immediately - it opens a 3-second cancellable countdown first, since motion
// false positives (a drop, a workout, a bag being jostled) are far more
// likely than a specific spoken phrase being misheard.
function ShakeSOSProvider({ children }) {
  const { user } = useAuth();
  // Opt-in (default OFF), the mirror of Voice's opt-out default - a
  // deliberately more cautious default for a trigger that's easier to fire
  // by accident.
  const [enabled, setEnabledState] = useState(() => localStorage.getItem(STORAGE_KEY) === "true");
  const [status, setStatus] = useState("idle");
  const [retryToken, setRetryToken] = useState(0);

  const isCitizen = user?.role === "citizen";
  const active = isCitizen && enabled;
  const supported = isCitizen && motionSupported;

  const setEnabled = async (value) => {
    if (value && typeof DeviceMotionEvent?.requestPermission === "function") {
      // Must be called synchronously within the checkbox's onChange (a real
      // user gesture) - iOS rejects requestPermission() otherwise. Awaiting
      // its own returned promise afterward is fine; it's the call itself
      // that has to happen inside the gesture, which it does here.
      try {
        const result = await DeviceMotionEvent.requestPermission();
        if (result !== "granted") {
          localStorage.setItem(STORAGE_KEY, "false");
          setEnabledState(false);
          setStatus("blocked");
          return;
        }
      } catch {
        localStorage.setItem(STORAGE_KEY, "false");
        setEnabledState(false);
        setStatus("blocked");
        return;
      }
    }
    localStorage.setItem(STORAGE_KEY, value ? "true" : "false");
    setEnabledState(value);
  };

  const retry = () => setRetryToken((t) => t + 1);

  useEffect(() => {
    if (!active) {
      setStatus("idle");
      return;
    }
    if (!motionSupported) {
      setStatus("unsupported");
      return;
    }

    let cancelled = false;
    let lastMag = null;
    let lastSampleAt = 0;
    let shakeTimestamps = [];
    let lastTriggerAt = 0;
    let countdownActive = false;
    let countdownInterval = null;
    let countdownTimeout = null;

    const renderCountdownToast = (secondsLeft) => (t) => (
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <span>Shake SOS firing in {secondsLeft}s...</span>
        <button
          className="safety-btn"
          onClick={() => {
            clearInterval(countdownInterval);
            clearTimeout(countdownTimeout);
            countdownActive = false;
            toast.dismiss(t.id);
            if (!cancelled) setStatus("listening");
          }}
        >
          Cancel
        </button>
      </div>
    );

    const fireSOS = async () => {
      countdownActive = false;
      lastTriggerAt = Date.now();
      setStatus("triggered");
      try {
        const location = await getCurrentPosition().catch(() => null);
        if (!location) {
          toast.error("Shake detected, but couldn't get your location — SOS not sent");
        } else {
          const alert = await triggerSOS({
            lat: location.lat,
            lng: location.lng,
            message: "Shake SOS triggered",
          });
          // Same response-shape branching as SOSButton.jsx, so shake-triggered
          // alerts give the same accurate contacts-notified feedback.
          if (!alert.smsEnabled) {
            toast.success("SOS sent to police. Emergency contact texting isn't set up yet.");
          } else if (alert.contactsTotal === 0) {
            toast.success("SOS sent to police. Add emergency contacts to also alert them by SMS.");
          } else if (alert.contactsNotified === alert.contactsTotal) {
            toast.success(`SOS sent — ${alert.contactsNotified} emergency contact(s) texted.`);
          } else {
            toast.error(`SOS sent, but only ${alert.contactsNotified}/${alert.contactsTotal} contacts could be texted.`);
          }
        }
      } catch (err) {
        toast.error(err.response?.data?.message || "Failed to send SOS");
      }
      setTimeout(() => {
        if (!cancelled) setStatus("listening");
      }, COOLDOWN_MS);
    };

    const beginCountdown = () => {
      countdownActive = true;
      if (navigator.vibrate) navigator.vibrate(200);

      let secondsLeft = COUNTDOWN_MS / 1000;
      setStatus(`countdown:${secondsLeft}`);
      toast.custom(renderCountdownToast(secondsLeft), { id: COUNTDOWN_TOAST_ID, duration: Infinity });

      countdownInterval = setInterval(() => {
        secondsLeft -= 1;
        if (secondsLeft > 0) {
          setStatus(`countdown:${secondsLeft}`);
          toast.custom(renderCountdownToast(secondsLeft), { id: COUNTDOWN_TOAST_ID, duration: Infinity });
        }
      }, 1000);

      countdownTimeout = setTimeout(() => {
        clearInterval(countdownInterval);
        toast.dismiss(COUNTDOWN_TOAST_ID);
        fireSOS();
      }, COUNTDOWN_MS);
    };

    const handleMotion = (event) => {
      const now = Date.now();
      if (now - lastSampleAt < SAMPLE_INTERVAL_MS) return;
      lastSampleAt = now;

      const acc = event.accelerationIncludingGravity;
      if (!acc || (acc.x == null && acc.y == null && acc.z == null)) return;

      const currentMag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      if (lastMag !== null) {
        const delta = Math.abs(currentMag - lastMag);
        if (delta > SHAKE_THRESHOLD) {
          shakeTimestamps.push(now);
          shakeTimestamps = shakeTimestamps.filter((t) => now - t < SHAKE_WINDOW_MS);
          if (
            shakeTimestamps.length >= SHAKE_COUNT_TRIGGER &&
            !countdownActive &&
            now - lastTriggerAt > COOLDOWN_MS
          ) {
            shakeTimestamps = [];
            beginCountdown();
          }
        }
      }
      lastMag = currentMag;
    };

    window.addEventListener("devicemotion", handleMotion);
    setStatus("listening");

    return () => {
      cancelled = true;
      window.removeEventListener("devicemotion", handleMotion);
      clearInterval(countdownInterval);
      clearTimeout(countdownTimeout);
      toast.dismiss(COUNTDOWN_TOAST_ID);
    };
  }, [active, retryToken]);

  return (
    <ShakeSOSContext.Provider value={{ enabled, setEnabled, status, supported, retry }}>
      {children}
    </ShakeSOSContext.Provider>
  );
}

function useShakeSOS() {
  return useContext(ShakeSOSContext);
}

export { ShakeSOSProvider, useShakeSOS };
