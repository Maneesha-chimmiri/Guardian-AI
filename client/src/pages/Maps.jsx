import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import DashboardLayout from "../layouts/DashboardLayout";
import LeafletMap from "../components/maps/LeafletMap";
import Hospitals from "../components/maps/Hospitals";
import PoliceStations from "../components/maps/PoliceStations";
import { useLocation } from "../hooks/useLocation";
import { getNearbyHospitals, getNearbyPoliceStations, MapServiceError } from "../services/mapService";
import "./Maps.css";

const RADIUS_OPTIONS_KM = [2, 5, 10, 20];

const LOCATION_ERROR_MESSAGES = {
  PERMISSION_DENIED: "Location access denied — enable location permission in your browser settings.",
  POSITION_UNAVAILABLE: "GPS signal unavailable right now.",
  TIMEOUT: "Location request timed out.",
  UNSUPPORTED: "Geolocation isn't supported by this browser.",
  UNKNOWN: "Couldn't determine your location.",
};

const LOAD_ERROR_MESSAGES = {
  TIMEOUT: "Couldn't reach any map service right now. Please try again shortly.",
  HTTP_ERROR: "The map service returned an error. Please try again shortly.",
  INVALID_COORDINATES: "Your location looks invalid — try refreshing the page.",
  UNKNOWN: "Something went wrong loading nearby places.",
};

function Maps() {
  const { location, error, errorCode } = useLocation({ watch: true });
  const [view, setView] = useState("hospitals");
  const [radiusKm, setRadiusKm] = useState(5);
  const [hospitals, setHospitals] = useState([]);
  const [stations, setStations] = useState([]);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [loadErrorCode, setLoadErrorCode] = useState(null);

  // Round to ~100m so minor GPS jitter from watchPosition doesn't refire the
  // lookup - real movement, or a radius change, still triggers a fresh search.
  const locationKey = location ? `${location.lat.toFixed(3)},${location.lng.toFixed(3)},${radiusKm}` : null;

  useEffect(() => {
    if (!location) return;
    setLoadingPlaces(true);
    setLoadErrorCode(null);
    Promise.all([getNearbyHospitals(location, radiusKm), getNearbyPoliceStations(location, radiusKm)])
      .then(([h, s]) => {
        setHospitals(h);
        setStations(s);
      })
      .catch((err) => {
        setHospitals([]);
        setStations([]);
        setLoadErrorCode(err instanceof MapServiceError ? err.code : "UNKNOWN");
        toast.error("Couldn't load nearby hospitals/police right now");
      })
      .finally(() => setLoadingPlaces(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationKey]);

  const markers = useMemo(() => {
    if (!location) return [];
    const me = { id: "me", lat: location.lat, lng: location.lng, label: "You are here", color: "blue" };
    const others = view === "hospitals" ? hospitals : stations;
    const color = view === "hospitals" ? "red" : "green";
    return [
      me,
      ...others.map((o) => ({ id: o.id, lat: o.lat, lng: o.lng, label: o.name, color, distanceKm: o.distanceKm })),
    ];
  }, [location, view, hospitals, stations]);

  return (
    <DashboardLayout>
      <div className="maps-page">
        <h1 className="maps-title">Live Map</h1>
        <p className="maps-subtitle">
          {error ? error : "Your live location with nearby hospitals and police stations."}
        </p>

        {errorCode && (
          <div className="maps-error-banner">{LOCATION_ERROR_MESSAGES[errorCode] || LOCATION_ERROR_MESSAGES.UNKNOWN}</div>
        )}

        <div className="maps-grid">
          <div className="map-card">
            <LeafletMap center={location} height={550} markers={markers} />
          </div>

          <div className="nearby-card">
            <div style={{ display: "flex", gap: "10px", marginBottom: "15px" }}>
              <button
                className="contact-btn"
                style={{ opacity: view === "hospitals" ? 1 : 0.5 }}
                onClick={() => setView("hospitals")}
              >
                Hospitals
              </button>
              <button
                className="contact-btn"
                style={{ opacity: view === "police" ? 1 : 0.5 }}
                onClick={() => setView("police")}
              >
                Police
              </button>
            </div>

            <div className="maps-radius-row">
              {RADIUS_OPTIONS_KM.map((km) => (
                <button
                  key={km}
                  className="contact-btn"
                  style={{ opacity: radiusKm === km ? 1 : 0.5 }}
                  onClick={() => setRadiusKm(km)}
                >
                  {km} km
                </button>
              ))}
            </div>

            {loadErrorCode && (
              <div className="maps-error-banner">{LOAD_ERROR_MESSAGES[loadErrorCode] || LOAD_ERROR_MESSAGES.UNKNOWN}</div>
            )}

            {loadingPlaces ? (
              <p>{view === "hospitals" ? "Loading nearby hospitals..." : "Loading police stations..."}</p>
            ) : view === "hospitals" ? (
              <Hospitals hospitals={hospitals} radiusKm={radiusKm} />
            ) : (
              <PoliceStations stations={stations} radiusKm={radiusKm} />
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}

export default Maps;
