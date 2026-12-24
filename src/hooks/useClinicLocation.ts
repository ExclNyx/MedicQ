import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocationObject, LocationObjectCoords } from 'expo-location';
import { CLINIC } from '@/constants/clinic';
import {
  Coords,
  distanceMeters,
  getCurrentCoords,
  requestLocationPermission,
  reverseGeocode,
  watchCoords,
} from '@/services/location.service';
import { notificationService } from '@/services/notification.service';

/** Posisi pasien + status geofence puskesmas. Tracking berhenti otomatis saat layar ditutup. */
export function useClinicLocation() {
  const [permission, setPermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [coords, setCoords] = useState<LocationObjectCoords | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastGeocoded = useRef<Coords | null>(null);
  const wasInside = useRef(false);

  const distance = coords ? Math.round(distanceMeters(coords, CLINIC)) : null;
  const inside = distance !== null && distance <= CLINIC.radius;

  const onFix = useCallback((loc: LocationObject) => {
    setCoords(loc.coords);
    // Geocoding dibatasi: hanya jika pindah >50 m dari titik geocode terakhir.
    const last = lastGeocoded.current;
    if (!last || distanceMeters(last, loc.coords) > 50) {
      lastGeocoded.current = loc.coords;
      reverseGeocode(loc.coords).then(setAddress).catch(() => setAddress(null));
    }
  }, []);

  useEffect(() => {
    let sub: { remove: () => void } | undefined;
    let cancelled = false;
    (async () => {
      try {
        const ok = await requestLocationPermission();
        if (cancelled) return;
        setPermission(ok ? 'granted' : 'denied');
        if (!ok) return;
        onFix(await getCurrentCoords());
        const s = await watchCoords(onFix);
        if (cancelled) s.remove();
        else sub = s;
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Lokasi tidak dapat dibaca.');
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove(); // hentikan subscription agar GPS tidak terus aktif
    };
  }, [onFix]);

  // Task 3B: event masuk/keluar area. shortcut: tanpa hysteresis, tambah margin jika notifikasi berkedip di tepi radius.
  useEffect(() => {
    if (!coords || inside === wasInside.current) return;
    wasInside.current = inside;
    notificationService.showLocalNotification(
      inside ? 'Anda berada di area puskesmas' : 'Anda keluar dari area puskesmas',
      inside ? 'Pendaftaran kunjungan dapat dilakukan.' : `Pendaftaran hanya bisa dalam radius ${CLINIC.radius} m.`,
      'patient-access',
    );
  }, [inside, coords]);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      onFix(await getCurrentCoords());
    } catch (e: any) {
      setError(e?.message || 'Lokasi tidak dapat dibaca.');
    }
  }, [onFix]);

  return { permission, coords, address, error, distance, inside, refresh };
}
