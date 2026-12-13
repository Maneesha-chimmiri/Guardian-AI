import { useEffect, useState } from "react";
import { cacheLocation } from "../services/locationService";

const ERROR_CODE_BY_GEOLOCATION_CODE = {
  1: "PERMISSION_DENIED",
  2: "POSITION_UNAVAILABLE",
  3: "TIMEOUT",
};

export function useLocation({ watch = false } = {}) {
  const [location, setLocation] = useState(null);
  const [error, setError] = useState(null);
  const [errorCode, setErrorCode] = useState(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser.");
      setErrorCode("UNSUPPORTED");
      return;
    }

    const onSuccess = (pos) => {
      cacheLocation(pos.coords.latitude, pos.coords.longitude);
      setLocation({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      });
      setError(null);
      setErrorCode(null);
    };

    const onError = (err) => {
      setError(err.message);
      setErrorCode(ERROR_CODE_BY_GEOLOCATION_CODE[err.code] || "UNKNOWN");
    };

    if (watch) {
      const watchId = navigator.geolocation.watchPosition(onSuccess, onError, {
        enableHighAccuracy: true,
      });
      return () => navigator.geolocation.clearWatch(watchId);
    }

    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
    });
  }, [watch]);

  return { location, error, errorCode };
}
