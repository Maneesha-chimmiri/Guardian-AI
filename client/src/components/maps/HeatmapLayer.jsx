import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet.heat";

// Imperative Leaflet heat layer, following the same "useMap() + effect,
// render nothing" shape as LeafletMap.jsx's ClickListener helper.
function HeatmapLayer({ points = [], radius = 25, blur = 15, maxZoom = 17 }) {
  const map = useMap();

  useEffect(() => {
    if (!map || !points.length) return;

    const heatPoints = points
      .filter((p) => p.lat != null && p.lng != null)
      .map((p) => [p.lat, p.lng, p.intensity ?? 0.5]);

    const heatLayer = L.heatLayer(heatPoints, { radius, blur, maxZoom }).addTo(map);

    return () => {
      map.removeLayer(heatLayer);
    };
  }, [map, points, radius, blur, maxZoom]);

  return null;
}

export default HeatmapLayer;
