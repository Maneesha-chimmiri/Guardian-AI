import NearbyPlaceCard from "./NearbyPlaceCard";

function PoliceStations({ stations, radiusKm }) {
  if (!stations.length) {
    return (
      <p>
        No police stations found within {radiusKm} km. Try increasing the search radius.
      </p>
    );
  }

  return (
    <>
      {stations.map((s) => (
        <NearbyPlaceCard key={s.id} place={s} icon="👮" />
      ))}
    </>
  );
}

export default PoliceStations;
