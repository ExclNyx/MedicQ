import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { UserModel } from '@/types';

export type PersistedThemeMode = 'system' | 'light' | 'dark';

interface AuthState {
  user: UserModel | null;
  isLoading: boolean;
  isInitialized: boolean;
  hasHydrated: boolean;
  themeMode: PersistedThemeMode;

  setUser: (user: UserModel | null) => void;
  updateDisplayName: (displayName: string) => void;
  setLoading: (loading: boolean) => void;
  setInitialized: (initialized: boolean) => void;
  setHasHydrated: (hydrated: boolean) => void;
  setThemeMode: (mode: PersistedThemeMode) => void;
  cycleThemeMode: () => void;
}

/**
 * Global State & State Persistence (Sprint 10 — Task 01 & Task 02).
 *
 * - Menyimpan state lintas halaman (user profil & preferensi tema) pada satu sumber kebenaran.
 * - Mempertahankan data non-sensitif di AsyncStorage agar pulih saat aplikasi dibuka kembali (rehydration).
 * - Token autentikasi sensitif tetap dikelola terpisah di SecureStore (services/firebase.ts).
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isLoading: false,
      isInitialized: false,
      hasHydrated: false,
      themeMode: 'system',

      setUser: (user) => set({ user }),
      updateDisplayName: (displayName) =>
        set((state) => ({
          user: state.user ? { ...state.user, displayName } : null,
        })),
      setLoading: (isLoading) => set({ isLoading }),
      setInitialized: (isInitialized) => set({ isInitialized }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      setThemeMode: (themeMode) => set({ themeMode }),
      cycleThemeMode: () =>
        set((state) => ({
          themeMode:
            state.themeMode === 'system'
              ? 'light'
              : state.themeMode === 'light'
                ? 'dark'
                : 'system',
        })),
    }),
    {
      name: 'medicq-app-state-v1',
      skipHydration: Platform.OS === 'web' && typeof window === 'undefined',
      storage: createJSONStorage(() => AsyncStorage),
      // Firebase menjadi sumber identitas. Abaikan profil dari cache versi lama.
      partialize: state => ({ themeMode: state.themeMode }),
      merge: (saved, current) => {
        const mode = (saved as { themeMode?: unknown } | null)?.themeMode;
        return { ...current, themeMode: mode === 'light' || mode === 'dark' ? mode : 'system' };
      },
      onRehydrateStorage: initial => () => initial.setHasHydrated(true),
    },
  ),
);
