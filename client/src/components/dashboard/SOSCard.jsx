import { useEffect, useState } from "react";
import "./DashboardWidgets.css";
import { FaPhoneAlt } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { getContacts } from "../../services/contactService";

function SOSCard() {
  const navigate = useNavigate();
  const [contactCount, setContactCount] = useState(null);

  useEffect(() => {
    getContacts().then((c) => setContactCount(c.length)).catch(() => setContactCount(0));
  }, []);

  return (
    <div className="panel">

      <h2>🚨 Emergency SOS</h2>

      <p>
        Instantly notify emergency contacts with your live location.
      </p>

      <button className="sos-btn" onClick={() => navigate("/sos")}>

        <FaPhoneAlt />

        Send Emergency SOS

      </button>

      <div className="sos-info">

        <div>

          <h3>Emergency Contacts</h3>

          <span>{contactCount === null ? "..." : `${contactCount} Saved`}</span>

        </div>

        <div>

          <h3>Status</h3>

          <span className="active-status">
            Ready
          </span>

        </div>

      </div>

    </div>
  );
}

export default SOSCard;
