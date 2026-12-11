import { useEffect, useState } from "react";
import "./DashboardWidgets.css";
import { useLocation } from "../../hooks/useLocation";
import { getNearbyIncidents } from "../../services/crimeService";

const RISK_COLORS = {
  low: "#10B981",
  medium: "#F59E0B",
  high: "#F97316",
  very_high: "#EF4444",
};

const RISK_LABELS = {
  low: "Low Risk",
  medium: "Medium Risk",
  high: "High Risk",
  very_high: "Very High Risk",
};

function CrimeRiskCard() {
  const { location } = useLocation();
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!location) return;
    getNearbyIncidents(location.lat, location.lng, 3000).then(setData).catch(() => {});
  }, [location?.lat, location?.lng]);

  return (
    <div className="panel">
      <div className="panel-header">
        <h2>🧭 Area Crime Risk</h2>
        {data && (
          <span className="badge" style={{ background: RISK_COLORS[data.riskLevel], color: "white" }}>
            {RISK_LABELS[data.riskLevel]}
          </span>
        )}
      </div>

      {!location ? (
        <p>Waiting for your location...</p>
      ) : !data ? (
        <p>Loading area risk...</p>
      ) : (
        <>
          <h2 style={{ fontSize: 36, marginBottom: 5 }}>{data.riskScore}</h2>
          <p style={{ marginBottom: 15 }}>Crime Score (0-100)</p>

          <p style={{ fontWeight: 600, marginBottom: 5 }}>Most common nearby:</p>
          <p style={{ marginBottom: 15 }}>
            {data.commonCrimeTypes.length
              ? data.commonCrimeTypes.map((c) => c.crimeType).join(", ")
              : "No recent crime reports nearby"}
          </p>

          <p style={{ fontWeight: 600, marginBottom: 5 }}>Safety recommendation:</p>
          <p>{data.safetyRecommendation}</p>
        </>
      )}
    </div>
  );
}

export default CrimeRiskCard;
