// Tetap dukung konfigurasi instalasi lama yang hanya menerima isian manual.
export const isKtpScanEnabled = () =>
  process.env.EXPO_PUBLIC_KTP_OCR_MOCK?.trim().toLowerCase() !== 'true';
