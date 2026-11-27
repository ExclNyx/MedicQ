/** Tanggal lokal perangkat dalam format YYYY-MM-DD. */
export function getTodayString(): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function toDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  if (typeof value === 'string' || typeof value === 'number') return new Date(value);
  return new Date(0);
}

export function toNullableDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  return toDate(value);
}

export function toIso(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
