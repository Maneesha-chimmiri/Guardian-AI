import { useEffect, useState } from "react";
import DashboardLayout from "../layouts/DashboardLayout";
import { FaAddressBook, FaBolt, FaEnvelope, FaPhoneAlt, FaShieldAlt, FaUserAlt, FaUserShield } from "react-icons/fa";
import { useAuth } from "../context/AuthContext";
import { getContacts } from "../services/contactService";
import { getActiveSOS, getMySOS } from "../services/sosService";
import "./Profile.css";

function Profile() {
  const { user } = useAuth();
  const isPolice = user?.role === "police";
  const [contactCount, setContactCount] = useState(null);
  const [sosCount, setSosCount] = useState(null);
  const [activeAlertCount, setActiveAlertCount] = useState(null);

  useEffect(() => {
    if (isPolice) {
      getActiveSOS().then((a) => setActiveAlertCount(a.length)).catch(() => setActiveAlertCount(0));
      return;
    }
    getContacts().then((c) => setContactCount(c.length)).catch(() => setContactCount(0));
    getMySOS().then((s) => setSosCount(s.length)).catch(() => setSosCount(0));
  }, [isPolice]);

  const initial = user?.name?.charAt(0).toUpperCase() || "?";

  return (
    <DashboardLayout>
      <div className="profile-page">
        <FaShieldAlt className="profile-bg-icon profile-bg-icon-1" />
        <FaShieldAlt className="profile-bg-icon profile-bg-icon-2" />
        <FaShieldAlt className="profile-bg-icon profile-bg-icon-3" />

        <div className="profile-avatar">{initial}</div>

        <div className="profile-card">
          <h2>{user?.name}</h2>

          <span className={`profile-role-badge ${isPolice ? "police" : "citizen"}`}>
            {isPolice ? <FaUserShield /> : <FaUserAlt />}
            {isPolice ? "Police Officer" : "Citizen"}
          </span>

          <div className="profile-detail-row">
            <FaEnvelope /> {user?.email}
          </div>
        </div>

        <div className="profile-stats-grid">
          {isPolice ? (
            <>
              <div className="profile-stat-card">
                <FaBolt />
                <div>
                  <h3>{activeAlertCount ?? "..."}</h3>
                  <p>Active SOS Alerts</p>
                </div>
              </div>

              <div className="profile-stat-card">
                <FaShieldAlt />
                <div>
                  <h3>Live</h3>
                  <p>Monitoring in real time</p>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="profile-stat-card">
                <FaAddressBook />
                <div>
                  <h3>{contactCount ?? "..."}</h3>
                  <p>Emergency Contacts</p>
                </div>
              </div>

              <div className="profile-stat-card">
                <FaPhoneAlt />
                <div>
                  <h3>{sosCount ?? "..."}</h3>
                  <p>SOS Alerts Sent</p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

export default Profile;
