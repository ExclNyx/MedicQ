// Region harus SAMA dengan lokasi database Firestore kamu
// (Firebase Console -> Firestore Database -> tab Data -> lihat "Location").
// Jakarta = asia-southeast2. Ubah juga EXPO_PUBLIC_FUNCTIONS_REGION di .env aplikasi.
module.exports = {
  REGION: 'asia-southeast2',
  OCR_URL: 'https://api.ocr.space/parse/image',
  EXPO_PUSH_URL: 'https://exp.host/--/api/v2/push/send',
  OCR_MAX_PER_DAY: 20, // batas scan KTP per akun per hari
  OCR_MAX_BASE64_CHARS: 7_000_000, // ~5 MB gambar
};
