import { useEffect, useState } from "react";
import "./DashboardWidgets.css";
import { getMySOS } from "../../services/sosService";

function AlertPanel() {
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    getMySOS()
      .then((sos) =>
        setAlerts(
          sos.map((s) => `SOS ${s.status === "resolved" ? "resolved" : "sent"} — ${new Date(s.createdAt).toLocaleString()}`)
        )
      )
      .catch(() => {});
  }, []);

  return (
    <div className="panel">

      <h2>
        🔔 Recent Alerts
      </h2>

      <div className="alert-list">
        {alerts.length === 0 ? (
          <p>No alerts yet — you're all clear.</p>
        ) : (
          alerts.map((item, index) => (
            <div className="alert-item" key={index}>
              <div className="alert-dot"></div>
              <p>{item}</p>
            </div>
          ))
        )}
      </div>

    </div>
  );
}

export default AlertPanel;
