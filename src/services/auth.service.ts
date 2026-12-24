import { supabase } from '@/lib/supabase';
import { cancelReminder, reminders } from '@/services/push';
import { UserModel } from '@/types';
import { userRepository } from '@/services/user.repository';
import { useAuthStore } from '@/hooks/useAuthStore';

export function getAuthErrorMessage(error: unknown): string {
  const value = error as { code?: string; message?: string; status?: number };
  const code = value?.code ?? '';
  const message = value?.message ?? '';

  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return 'Email atau kata sandi salah.';
  }
  if (code === 'email_exists' || /user already registered/i.test(message)) {
    return 'Email ini sudah terdaftar. Silakan masuk.';
  }
  if (code === 'weak_password' || /password should be at least/i.test(message)) {
    return 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.';
  }
  if (code === 'email_not_confirmed') {
    return 'Email belum dikonfirmasi. Periksa kotak masuk atau nonaktifkan konfirmasi email untuk pengujian modul.';
  }
  if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') {
    return 'Terlalu banyak percobaan. Coba lagi beberapa saat.';
  }
  if (/network|fetch failed/i.test(message)) {
    return 'Tidak ada koneksi internet. Periksa jaringan Anda.';
  }
  if (code === '42501' || value?.status === 403) {
    return 'Akses database ditolak. Periksa kebijakan Row Level Security (RLS) Supabase.';
  }

  return message || 'Terjadi kesalahan. Silakan coba lagi.';
}

export class AuthService {
  async signInWithEmail(email: string, password: string): Promise<UserModel> {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw error;

    const profile = await userRepository.getById(data.user.id);
    if (!profile) {
      await supabase.auth.signOut();
      throw new Error(
        'Profil akun belum tersedia di tabel public.users. Pastikan trigger pembuatan profil pada schema Supabase sudah dijalankan.',
      );
    }

    return profile;
  }

  async registerPatient(
    email: string,
    password: string,
    displayName: string,
  ): Promise<string> {
    const normalizedEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        data: {
          displayName: displayName.trim(),
          role: 'patient',
        },
      },
    });
    if (error) throw error;
    if (!data.user) throw new Error('Supabase tidak mengembalikan data pengguna.');

    // Trigger SQL membuat profil secara otomatis. Upsert ini menjadi fallback
    // bila konfirmasi email dimatikan dan sesi langsung tersedia.
    if (data.session) {
      await userRepository.create(data.user.id, {
        email: normalizedEmail,
        role: 'patient',
        displayName: displayName.trim(),
      });
      // Sinkronkan store segera agar route guard tidak mendahului event SIGNED_IN.
      const profile = await userRepository.getById(data.user.id);
      useAuthStore.getState().setUser(profile);
      useAuthStore.getState().setInitialized(true);
    }

    return data.user.id;
  }

  async signOut(): Promise<void> {
    const user = useAuthStore.getState().user;
    if (user?.role === 'patient') {
      try {
        const pending = await reminders(user.uid);
        await Promise.all(pending.map(item => cancelReminder(item.identifier)));
      } catch {
        console.warn('[MedicQ] Pengingat lokal tidak dapat dibersihkan.');
      }
    }
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    useAuthStore.getState().setUser(null);
    // Supabase menghapus sesi dari adapter SecureStore saat signOut berhasil.
  }
}

export const authService = new AuthService();
