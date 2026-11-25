import * as Location from 'expo-location';

export type Coords = { latitude: number; longitude: number };

/** Task 1: minta izin lokasi saat aplikasi aktif (foreground). */
export async function requestLocationPermission(): Promise<boolean> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === 'granted';
}

/** Ambil satu posisi dengan akurasi tinggi (dipakai hanya saat pengguna menekan "Ambil Lokasi"). */
export function getCurrentCoords() {
  return Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
}

/** Tracking hemat baterai: akurasi seimbang, update hanya tiap >=10 m dan >=5 dtk. Panggil .remove() saat selesai. */
export function watchCoords(onFix: (loc: Location.LocationObject) => void) {
  return Location.watchPositionAsync(
    { accuracy: Location.Accuracy.Balanced, distanceInterval: 10, timeInterval: 5000 },
    onFix,
  );
}

/** Task 3A: reverse geocoding, koordinat -> alamat. */
export async function reverseGeocode(c: Coords): Promise<string | null> {
  const [p] = await Location.reverseGeocodeAsync(c);
  if (!p) return null;
  return [p.street, p.district, p.city].filter(Boolean).join(', ') || null;
}

/** Jarak dua titik dalam meter (rumus haversine). */
export function distanceMeters(a: Coords, b: Coords): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
