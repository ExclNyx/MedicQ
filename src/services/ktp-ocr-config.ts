/**
 * Scan KTP berjalan di server (Cloud Function scanKtp). API key OCR disimpan sebagai
 * secret Firebase, BUKAN di aplikasi. Mock = matikan scan dan isi data manual.
 */
export const isMockKtpOcr = () =>
  (process.env.EXPO_PUBLIC_KTP_OCR_MOCK ?? "false").trim().toLowerCase() ===
  "true";
