function NearbyPlaceCard({ place, icon }) {
  return (
    <div className="nearby-item">
      <div className="nearby-item-main">
        <span className="nearby-item-name">
          {icon} {place.name}
        </span>
        {place.address && <span className="nearby-item-address">📍 {place.address}</span>}
        <span className="nearby-item-meta">
          {place.distanceKm} km · ETA ~{place.etaMinutes} min
        </span>
      </div>
      <div className="nearby-item-actions">
        <a
          className="nearby-navigate-btn"
          href={`https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`}
          target="_blank"
          rel="noreferrer noopener"
        >
          Navigate
        </a>
        {place.phone && (
          <a className="nearby-call-btn" href={`tel:${place.phone}`}>
            📞 Call
          </a>
        )}
      </div>
    </div>
  );
}

export default NearbyPlaceCard;
