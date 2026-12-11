import { useState } from "react";
import toast from "react-hot-toast";
import { triggerSOS } from "../../services/sosService";
import { useLocation } from "../../hooks/useLocation";

function SOSButton({ className = "sos-button", onSent }) {
  const { location, error: locationError } = useLocation();
  const [sending, setSending] = useState(false);

  const handleClick = async () => {
    if (!location) {
      toast.error(locationError || "Waiting for your location, try again in a moment.");
      return;
    }

    setSending(true);
    try {
      const alert = await triggerSOS({
        lat: location.lat,
        lng: location.lng,
        message: "Emergency SOS triggered",
      });

      if (!alert.smsEnabled) {
        toast.success("SOS sent to police. Emergency contact texting isn't set up yet.");
      } else if (alert.contactsTotal === 0) {
        toast.success("SOS sent to police. Add emergency contacts to also alert them by SMS.");
      } else if (alert.contactsNotified === alert.contactsTotal) {
        toast.success(`SOS sent — ${alert.contactsNotified} emergency contact(s) texted.`);
      } else {
        toast.error(`SOS sent, but only ${alert.contactsNotified}/${alert.contactsTotal} contacts could be texted.`);
      }

      onSent?.(alert);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send SOS");
    } finally {
      setSending(false);
    }
  };

  return (
    <button className={className} onClick={handleClick} disabled={sending}>
      {sending ? "Sending..." : "SOS"}
    </button>
  );
}

export default SOSButton;
