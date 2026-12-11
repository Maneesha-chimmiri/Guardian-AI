import "./DashboardWidgets.css";
import { FaMapMarkedAlt } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { useLocation } from "../../hooks/useLocation";
import LeafletMap from "../maps/LeafletMap";

function MapCard() {
  const navigate = useNavigate();
  const { location } = useLocation();

  return (
    <div className="panel">

      <div className="panel-header">

        <h2>
          <FaMapMarkedAlt /> Live Location
        </h2>

        <span className="badge">
          {location ? "GPS Active" : "Locating..."}
        </span>

      </div>

      <div onClick={() => navigate("/maps")} style={{ cursor: "pointer" }}>
        {location ? (
          <LeafletMap
            center={location}
            zoom={13}
            height={280}
            markers={[{ id: "me", lat: location.lat, lng: location.lng, highlight: true }]}
          />
        ) : (
          <div className="map-placeholder">📍 Waiting for GPS...</div>
        )}
      </div>

      <div className="map-info">

        <div>

          <h4>Current Status</h4>

          <span className="active-status">

            {location ? "Location Shared" : "Locating"}

          </span>

        </div>

        <div>

          <h4>Nearby Police</h4>

          <span>

            4 Stations

          </span>

        </div>

      </div>

    </div>
  );
}

export default MapCard;
