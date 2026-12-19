import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocationObject, LocationObjectCoords } from 'expo-location';
import { CLINIC, GEOFENCE_EXIT_MARGIN } from '@/constants/clinic';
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
    let sub: { remove: () => void } | undefined;
    let cancelled = false;
    (async () => {
      try {
        const ok = await requestLocationPermission();
        if (cancelled) return;
        setPermission(ok ? 'granted' : 'denied');
        if (!ok) return;
        const fix = await getCurrentCoords();
        if (cancelled) return;
        onFix(fix);
        const s = await watchCoords(onFix);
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
  }, [onFix]));

  // Task 3B: event masuk/keluar area. Hysteresis: keluar hanya jika lewat radius + margin,
  // supaya notifikasi tidak berkedip di tepi radius.
  useEffect(() => {
    if (distance === null) return;
    const nowInside = wasInside.current
      ? distance <= CLINIC.radius + GEOFENCE_EXIT_MARGIN
      : distance <= CLINIC.radius;
    if (nowInside === wasInside.current) return;
    wasInside.current = nowInside;
    notificationService.showLocalNotification(
      nowInside ? 'Anda berada di area puskesmas' : 'Anda keluar dari area puskesmas',
      nowInside ? 'Pendaftaran kunjungan dapat dilakukan.' : `Pendaftaran hanya bisa dalam radius ${CLINIC.radius} m.`,
    );
  }, [distance]);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      onFix(await getCurrentCoords());
    } catch {
      setError('Lokasi tidak dapat dibaca. Aktifkan GPS dan coba lagi.');
    }
  }, [onFix]);

  return { permission, coords, address, error, distance, inside, refresh };
}
