import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Adapter penyimpanan sesi Supabase untuk Expo.
 * Android/iOS memakai SecureStore; web memakai localStorage karena SecureStore
 * hanya tersedia pada perangkat native. Nilai native dipecah agar token JWT
 * yang panjang tidak melewati batas ukuran satu item SecureStore.
 */
const CHUNK_SIZE = 1500;
const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

async function removeSecureValue(key: string): Promise<void> {
  const base = safeKey(key);
  const count = Number((await SecureStore.getItemAsync(`${base}.count`)) ?? 0);
  for (let index = 0; index < count; index += 1) {
    await SecureStore.deleteItemAsync(`${base}.${index}`);
  }
  await SecureStore.deleteItemAsync(`${base}.count`);
}

export const ExpoSecureStoreAdapter = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    }

    const base = safeKey(key);
    const count = Number((await SecureStore.getItemAsync(`${base}.count`)) ?? 0);
    if (!count) return null;

    const chunks: string[] = [];
    for (let index = 0; index < count; index += 1) {
      chunks.push((await SecureStore.getItemAsync(`${base}.${index}`)) ?? '');
    }
    return chunks.join('');
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      return;
    }

    await removeSecureValue(key);
    const base = safeKey(key);
    const chunks: string[] = [];
    for (let start = 0; start < value.length; start += CHUNK_SIZE) {
      chunks.push(value.slice(start, start + CHUNK_SIZE));
    }
    for (let index = 0; index < chunks.length; index += 1) {
      await SecureStore.setItemAsync(`${base}.${index}`, chunks[index]);
    }
    await SecureStore.setItemAsync(`${base}.count`, String(chunks.length));
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
      return;
    }
    await removeSecureValue(key);
  },
};

export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Konfigurasi Supabase belum lengkap. Isi EXPO_PUBLIC_SUPABASE_URL dan EXPO_PUBLIC_SUPABASE_ANON_KEY di file .env, lalu restart Expo.',
  );
}

/** Satu client Supabase untuk seluruh aplikasi MedicQ. */
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
