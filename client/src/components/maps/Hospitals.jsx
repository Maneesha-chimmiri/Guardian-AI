import NearbyPlaceCard from "./NearbyPlaceCard";

function Hospitals({ hospitals, radiusKm }) {
  if (!hospitals.length) {
    return (
      <p>
        No hospitals found within {radiusKm} km. Try increasing the search radius.
      </p>
    );
  }

  return (
    <>
      {hospitals.map((h) => (
        <NearbyPlaceCard key={h.id} place={h} icon="🏥" />
      ))}
    </>
  );
}

export default Hospitals;
