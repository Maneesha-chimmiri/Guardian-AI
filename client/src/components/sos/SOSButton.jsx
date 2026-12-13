import { useState } from "react";
import toast from "react-hot-toast";
import { triggerSOS } from "../../services/sosService";
import { getSOSLocation } from "../../services/locationService";
import { showSOSStatus } from "../../utils/sosFeedback";

function SOSButton({ className = "sos-button", onSent }) {
  const [sending, setSending] = useState(false);

  const handleClick = async () => {
    setSending(true);
    try {
      const location = await getSOSLocation();
      if (!location) {
        toast.error("Couldn't get your location (GPS denied and no previous location saved). Please enable location access and try again.");
        return;
      }
      const alert = await triggerSOS({
        ...location,
        message: "Emergency SOS triggered",
      });

      showSOSStatus(alert);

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
