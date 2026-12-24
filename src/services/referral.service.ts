import { supabase } from '@/lib/supabase';

const BUCKET = 'referrals';
export const REFERRAL_MAX_BYTES = 5 * 1024 * 1024;
export const REFERRAL_MIME = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

/** Berkas yang dipilih di perangkat (dari document picker atau kamera), belum di-upload. */
export type ReferralFile = { uri: string; name: string; mimeType: string; size: number | null };
/** Metadata berkas yang sudah tersimpan di Supabase Storage; ini yang ditulis ke tabel registrations. */
export type ReferralMeta = { path: string; name: string; mime: string; size: number };

const EXT_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** Picker kadang tidak memberi mimeType (terutama Android). Tebak dari ekstensi nama. */
export function guessMime(name: string, given?: string | null): string {
  if (given && REFERRAL_MIME.includes(given)) return given;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_MIME[ext] ?? given ?? '';
}

export function validateReferral(file: Pick<ReferralFile, 'mimeType' | 'size'>): string | null {
  if (!REFERRAL_MIME.includes(file.mimeType)) return 'Format harus PDF, JPG, PNG, atau WebP.';
  if (file.size && file.size > REFERRAL_MAX_BYTES) return 'Ukuran berkas maksimal 5 MB.';
  return null;
}

/** Upload ke <uid>/<timestamp>-<nama>. Folder uid dipakai policy RLS agar pasien hanya menulis miliknya. */
export async function uploadReferral(uid: string, file: ReferralFile): Promise<ReferralMeta> {
  const mime = guessMime(file.name, file.mimeType);

  let bytes: ArrayBuffer;
  try {
    bytes = await (await fetch(file.uri)).arrayBuffer();
  } catch {
    throw new Error('Berkas tidak dapat dibaca. Pilih ulang berkasnya.');
  }
  if (bytes.byteLength === 0) throw new Error('Berkas kosong. Pilih ulang berkasnya.');

  const error = validateReferral({ mimeType: mime, size: bytes.byteLength });
  if (error) throw new Error(error);

  const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_');
  const path = `${uid}/${Date.now()}-${safeName}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, bytes, {
    contentType: mime,
    upsert: false,
  });
  if (uploadError) {
    if (/bucket not found/i.test(uploadError.message)) {
      throw new Error("Bucket 'referrals' belum ada. Jalankan supabase/storage-referrals.sql di SQL Editor.");
    }
    if (/row-level security|unauthorized|violates/i.test(uploadError.message)) {
      throw new Error('Upload ditolak oleh kebijakan Storage. Pastikan storage-referrals.sql sudah dijalankan.');
    }
    throw uploadError;
  }
  return { path, name: file.name, mime, size: bytes.byteLength };
}

/** Bucket privat: berkas dibuka lewat signed URL yang kedaluwarsa (5 menit). */
export async function getReferralUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error || !data) throw error ?? new Error('Tautan berkas tidak tersedia.');
  return data.signedUrl;
}

/** Dipakai untuk membersihkan berkas yang sudah ter-upload bila pembuatan pendaftaran gagal. */
export async function removeReferral(path: string): Promise<void> {
  await supabase.storage.from(BUCKET).remove([path]);
}
