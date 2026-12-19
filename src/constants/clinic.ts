/**
 * Lokasi puskesmas untuk geofence.
 * Ubah lewat .env (EXPO_PUBLIC_CLINIC_*) atau ganti nilai default di bawah.
 */
const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return v && Number.isFinite(n) ? n : fallback;
};

export const CLINIC = {
  name: "Puskesmas MedicQ",
  latitude: num(process.env.EXPO_PUBLIC_CLINIC_LAT, -7.9666), // default: UMM Malang (contoh)
  longitude: num(process.env.EXPO_PUBLIC_CLINIC_LNG, 112.6326),
  radius: num(process.env.EXPO_PUBLIC_CLINIC_RADIUS, 8500), // meter
};

/** Margin keluar area (m). Mencegah notifikasi berkedip di tepi radius. */
export const GEOFENCE_EXIT_MARGIN = 30;

/** EXPO_PUBLIC_GEOFENCE_ENFORCED=false → tombol daftar tidak dikunci (emulator/demo). */
export const GEOFENCE_ENFORCED =
  (process.env.EXPO_PUBLIC_GEOFENCE_ENFORCED ?? "true").trim().toLowerCase() !==
  "false";
