import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import type { LocationObject, LocationObjectCoords } from 'expo-location';
import { CLINIC, GEOFENCE_ENFORCED } from '@/constants/clinic';
import {
  Coords,
  distanceMeters,
  getCurrentCoords,
  requestLocationPermission,
  reverseGeocode,
  watchCoords,
} from '@/services/location.service';
import { useAppLifecycle } from '@/hooks/useAppLifecycle';

/** Posisi pasien + status geofence puskesmas. Tracking berhenti otomatis saat layar ditutup. */
export function useClinicLocation() {
  const [permission, setPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [coords, setCoords] = useState<LocationObjectCoords | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastGeocoded = useRef<Coords | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);
  useAppLifecycle({ onForeground: () => { if (permission !== 'unknown') refresh(); } });

  const distance = coords ? Math.round(distanceMeters(coords, CLINIC)) : null;
  const inside = permission === 'granted' && !error && distance !== null && distance <= CLINIC.radius;

  const onFix = useCallback((loc: LocationObject) => {
    setError(null);
    setCoords(loc.coords);
    // Geocoding dibatasi: hanya jika pindah >50 m dari titik geocode terakhir.
    const last = lastGeocoded.current;
    if (!last || distanceMeters(last, loc.coords) > 50) {
      lastGeocoded.current = loc.coords;
      reverseGeocode(loc.coords).catch(() => null).then(value => {
        if (lastGeocoded.current === loc.coords) setAddress(value);
      });
    }
  }, []);

  useFocusEffect(useCallback(() => {
    if (!GEOFENCE_ENFORCED) return;
    let sub: { remove: () => void } | undefined;
    let cancelled = false;
    (async () => {
      setCoords(null);
      setAddress(null);
      setError(null);
      if (revision > 0) setPermission('unknown');
      try {
        const ok = await requestLocationPermission();
        if (cancelled) return;
        setPermission(ok ? 'granted' : 'denied');
        if (!ok) return;
        const fix = await getCurrentCoords();
        if (cancelled) return;
        onFix(fix);
        const s = await watchCoords(location => { if (!cancelled) onFix(location); });
        if (cancelled) s.remove();
        else sub = s;
      } catch {
        if (!cancelled) setError('Lokasi tidak dapat dibaca. Aktifkan GPS dan coba lagi.');
      }
    })();
    return () => {
      cancelled = true;
      lastGeocoded.current = null;
      sub?.remove(); // hentikan subscription agar GPS tidak terus aktif
    };
  }, [onFix, revision]));

  return { permission, coords, address, error, distance, inside, refresh };
}
