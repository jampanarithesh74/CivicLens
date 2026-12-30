import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_MAP_CENTER } from '../data/catalog';

export type LocationStatus = 'idle' | 'locating' | 'granted' | 'denied' | 'unavailable';

interface UserLocationState {
  center: [number, number];
  hasLocation: boolean;
  status: LocationStatus;
  retry: () => void;
}

let cachedCoords: [number, number] | null = null;
let cachedStatus: LocationStatus = 'idle';

export function useUserLocation(): UserLocationState {
  const [coords, setCoords] = useState<[number, number]>(
    () => cachedCoords ?? DEFAULT_MAP_CENTER,
  );
  const [hasLocation, setHasLocation] = useState<boolean>(() => cachedCoords !== null);
  const [status, setStatus] = useState<LocationStatus>(
    () => (cachedStatus === 'idle' ? 'locating' : cachedStatus),
  );

  const requestLocation = useCallback((force = false) => {
    if (!force && (cachedStatus === 'granted' || cachedStatus === 'denied' || cachedStatus === 'unavailable')) {
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      cachedStatus = 'unavailable';
      setCoords(DEFAULT_MAP_CENTER);
      setHasLocation(false);
      setStatus('unavailable');
      return;
    }

    cachedStatus = 'locating';
    setStatus('locating');

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextCoords: [number, number] = [
          position.coords.latitude,
          position.coords.longitude,
        ];
        cachedCoords = nextCoords;
        cachedStatus = 'granted';
        setCoords(nextCoords);
        setHasLocation(true);
        setStatus('granted');
      },
      () => {
        cachedStatus = 'denied';
        setCoords(DEFAULT_MAP_CENTER);
        setHasLocation(false);
        setStatus('denied');
      },
      { enableHighAccuracy: force, timeout: 9000, maximumAge: force ? 0 : 300000 },
    );
  }, []);

  useEffect(() => {
    requestLocation(false);
  }, [requestLocation]);

  const retry = useCallback(() => {
    requestLocation(true);
  }, [requestLocation]);

  return {
    center: coords,
    hasLocation,
    status,
    retry,
  };
}
