import type { Gender } from '@/types';

export function inferMimeType(uri: string, mime?: string | null, blobType?: string) {
  const type = [mime, blobType].find(value => value?.startsWith('image/'))?.toLowerCase();
  const extension = uri.split(/[?#]/)[0].split('.').pop()?.toLowerCase();
  if (type === 'image/webp' || (!type && extension === 'webp')) return 'image/webp';
  if (type === 'image/png' || (!type && extension === 'png')) return 'image/png';
  if (type === 'image/jpeg' || type === 'image/jpg' || (!type && (extension === 'jpg' || extension === 'jpeg'))) {
    return 'image/jpeg';
  }
  throw new Error('Pilih foto KTP berformat JPG atau PNG.');
}

// Ambil hanya kolom berlabel. Biarkan bagian yang tidak terbaca untuk diisi manual.
export function extractKtpFromRawText(text: string) {
  const lines = text.split(/\r?\n/).map(line => line.trim().replace(/\s+/g, ' '));
  const field = (label: RegExp) => lines.find(line => label.test(line))?.replace(label, '').trim() ?? '';
  const digits = field(/^NIK\b\s*:?\s*/i).replace(/\s/g, '');
  const birth = field(/^(?:tempat\s*\/?\s*)?(?:tgl\.?|tanggal)\s*lahir\b\s*:?\s*/i);
  const match = birth.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/);
  let dob = '';
  if (match) {
    const [, d, m, y] = match;
    const date = new Date(Number(y), Number(m) - 1, Number(d));
    if (date.getFullYear() === Number(y) && date.getMonth() === Number(m) - 1 && date.getDate() === Number(d)) {
      dob = [d.padStart(2, '0'), m.padStart(2, '0'), y].join('-');
    }
  }
  const sex = field(/^jenis\s*kelamin\b\s*:?\s*/i);
  const gender: Gender | null = /^perempuan\b/i.test(sex) ? 'female' : /^laki[\s-]*laki\b/i.test(sex) ? 'male' : null;
  return {
    nik: /^\d{16}$/.test(digits) ? digits : '',
    fullName: field(/^nama\b\s*:?\s*/i),
    dob,
    gender,
    address: field(/^alamat\b\s*:?\s*/i),
  };
}
