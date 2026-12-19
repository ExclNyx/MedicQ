export class VisitConflictError extends Error {}

/** Hanya pesan yang aman ditampilkan. Detail SDK dan isi respons tidak diteruskan ke UI. */
export function getFirebaseErrorMessage(error: unknown): string {
  if (error instanceof VisitConflictError) return 'Status kunjungan sudah berubah. Periksa kembali daftar kunjungan hari ini.';
  const raw = (error as { code?: unknown } | null)?.code;
  const code = typeof raw === 'string' ? raw.split('/').pop() : null;
  switch (code) {
    case 'permission-denied':
      return 'Akses ditolak. Masuk dengan akun yang sesuai atau hubungi petugas.';
    case 'unauthenticated':
      return 'Sesi berakhir. Silakan masuk kembali.';
    case 'unavailable':
    case 'network-request-failed':
      return 'Koneksi bermasalah. Periksa jaringan dan coba lagi.';
    case 'deadline-exceeded':
      return 'Waktu permintaan habis. Periksa koneksi lalu coba lagi.';
    case 'failed-precondition':
      return 'Data belum siap. Coba lagi atau hubungi petugas.';
    case 'not-found':
      return 'Data tidak ditemukan. Muat ulang halaman.';
    case 'resource-exhausted':
    case 'too-many-requests':
      return 'Terlalu banyak permintaan. Coba lagi nanti.';
    default:
      return 'Permintaan gagal. Silakan coba lagi atau hubungi petugas.';
  }
}
