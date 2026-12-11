import { MapContainer, TileLayer, Marker, Popup, Circle, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import HeatmapLayer from "./HeatmapLayer";

// Vite doesn't resolve Leaflet's default marker asset paths correctly out of
// the box, so point the default icon at the CDN copies instead.
const defaultIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const redIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet-color-markers@1.0.0/img/marker-icon-red.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const greenIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet-color-markers@1.0.0/img/marker-icon-green.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

// marker.color takes precedence when set (used by Maps.jsx for hospitals/
// police/user); every other existing caller only sets `highlight` and keeps
// its exact legacy red-or-default behavior since it never sets `color`.
const ICONS_BY_COLOR = { blue: defaultIcon, red: redIcon, green: greenIcon };

function resolveIcon(marker) {
  if (marker.color && ICONS_BY_COLOR[marker.color]) return ICONS_BY_COLOR[marker.color];
  return marker.highlight ? redIcon : defaultIcon;
}

function ClickListener({ onMapClick }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function LeafletMap({ center, zoom = 14, height = 400, markers = [], circles = [], heatmapPoints = [], onMapClick }) {
  if (!center) {
    return (
      <div className="map-placeholder" style={{ height }}>
        📍 Waiting for location...
      </div>
    );
  }

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      style={{ height, borderRadius: "15px", width: "100%" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {markers.map((marker) => (
        <Marker key={marker.id} position={[marker.lat, marker.lng]} icon={resolveIcon(marker)}>
          {marker.label && (
            <Popup>
              <div>{marker.label}</div>
              {marker.distanceKm !== undefined && (
                <>
                  <div>{marker.distanceKm} km away</div>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${marker.lat},${marker.lng}`}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Navigate
                  </a>
                </>
              )}
            </Popup>
          )}
        </Marker>
      ))}

      {circles.map((circle) => (
        <Circle
          key={circle.id}
          center={[circle.lat, circle.lng]}
          radius={circle.radiusMeters || 150}
          pathOptions={{
            color: circle.color || "#2563EB",
            fillOpacity: circle.fillOpacity ?? 0.2,
            weight: circle.weight ?? 2,
          }}
        />
      ))}

      {heatmapPoints.length > 0 && <HeatmapLayer points={heatmapPoints} />}

      {onMapClick && <ClickListener onMapClick={onMapClick} />}
    </MapContainer>
  );
}

export default LeafletMap;
