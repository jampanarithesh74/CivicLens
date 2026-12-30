import { useEffect, useState } from 'react';
import { DEFAULT_MAP_CENTER } from '../data/catalog';

export type LocationStatus = 'idle' | 'locating' | 'granted' | 'denied' | 'unavailable';

interface UserLocationState {
  center: [number, number];
  hasLocation: boolean;
  status: LocationStatus;
}

// Cache across route changes in the same tab so maps do not repeatedly re-prompt.
let cachedCoords: [number, number] | null = null;
let cachedStatus: LocationStatus = 'idle';

export function useUserLocation(): UserLocationState {
  const [state, setState] = useState<UserLocationState>(() => ({
    center: cachedCoords ?? DEFAULT_MAP_CENTER,
    hasLocation: cachedCoords !== null,
    status: cachedStatus === 'idle' ? 'locating' : cachedStatus,
  }));

  useEffect(() => {
    if (cachedStatus === 'granted' || cachedStatus === 'denied' || cachedStatus === 'unavailable') {
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      cachedStatus = 'unavailable';
      setState({
        center: DEFAULT_MAP_CENTER,
        hasLocation: false,
        status: 'unavailable',
      });
      return;
    }

    let cancelled = false;
    cachedStatus = 'locating';

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: [number, number] = [
          position.coords.latitude,
          position.coords.longitude,
        ];
        cachedCoords = coords;
        cachedStatus = 'granted';
        if (!cancelled) {
          setState({
            center: coords,
            hasLocation: true,
            status: 'granted',
          });
        }
      },
      () => {
        cachedStatus = 'denied';
        if (!cancelled) {
          setState({
            center: DEFAULT_MAP_CENTER,
            hasLocation: false,
            status: 'denied',
          });
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
