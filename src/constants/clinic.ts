/** Lokasi puskesmas untuk geofence. GANTI latitude/longitude dengan koordinat puskesmasmu. */
export const CLINIC = {
  name: 'Puskesmas MedicQ',
  latitude: -7.9666, // default: UMM Malang (contoh dari materi Week 10)
  longitude: 112.6326,
  radius: 500, // meter
};

/** false = tombol daftar tidak dikunci geofence (berguna untuk emulator/demo di luar area). */
export const GEOFENCE_ENFORCED = true;
