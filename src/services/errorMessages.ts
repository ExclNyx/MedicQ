type ErrorDetails = { code?: string; message?: string; name?: string; status?: number };

function getErrorDetails(error: unknown): ErrorDetails {
  return typeof error === "object" && error !== null ? error as ErrorDetails : {};
}

export function getHttpStatusMessage(status: number, serviceName = "API"): string {
  switch (status) {
    case 400: return `${serviceName}: permintaan tidak valid (HTTP 400).`;
    case 401: return `${serviceName}: autentikasi gagal (HTTP 401).`;
    case 403: return `${serviceName}: akses ditolak (HTTP 403 Forbidden).`;
    case 404: return `${serviceName}: endpoint atau data tidak ditemukan (HTTP 404).`;
    case 408: return `${serviceName}: waktu permintaan habis (HTTP 408).`;
    case 429: return `${serviceName}: terlalu banyak permintaan (HTTP 429). Coba lagi nanti.`;
    case 500: return `${serviceName}: terjadi kesalahan pada server (HTTP 500).`;
    case 502: case 503: case 504: return `${serviceName}: server tidak tersedia (HTTP ${status}). Coba lagi nanti.`;
    default: return `${serviceName}: ${status >= 500 ? "kesalahan server" : "permintaan gagal"} (HTTP ${status}).`;
  }
}

export function getSupabaseErrorMessage(error: unknown): string {
  const details = getErrorDetails(error);
  const code = details.code ?? "";
  const message = details.message ?? "";
  if (code === "42501" || /row-level security|permission denied/i.test(message)) return "Akses database ditolak oleh kebijakan RLS Supabase.";
  if (code === "PGRST116") return "Data tidak ditemukan.";
  if (code === "23505") return "Data sudah terdaftar. Periksa kembali informasi yang dimasukkan.";
  if (/network request failed|failed to fetch|networkerror/i.test(message)) return "Koneksi ke Supabase gagal. Periksa jaringan internet.";
  if (code === "401" || /jwt expired|invalid token/i.test(message)) return "Sesi login berakhir. Silakan masuk kembali.";
  return message || "Terjadi kesalahan pada Supabase. Silakan coba lagi.";
}


export function getRequestErrorMessage(error: unknown, serviceName = "Layanan"): string {
  const details = getErrorDetails(error);
  if (details.name === "AbortError") return `${serviceName}: permintaan timeout. Coba lagi.`;
  return getSupabaseErrorMessage(error);
}
