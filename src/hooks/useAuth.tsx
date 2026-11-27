import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { userRepository } from "@/services/user.repository";
import { useAuthStore } from "@/hooks/useAuthStore";
import type { UserModel } from "@/types";

interface AuthContextValue {
  user: UserModel | null;
  session: Session | null;
  isLoading: boolean;
  isInitialized: boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * AuthProvider
 * Mengelola session Supabase secara global.
 * - Memulihkan session ketika aplikasi dibuka.
 * - Mendengarkan perubahan authentication.
 * - Mengambil profil user dari Supabase.
 */
export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);

  const user = useAuthStore((state) => state.user);
  const syncStoreUser = useAuthStore((state) => state.setUser);
  const syncStoreLoading = useAuthStore((state) => state.setLoading);
  const syncStoreInitialized = useAuthStore((state) => state.setInitialized);

  const syncSession = useCallback(
    async (
      nextSession: Session | null,
      isActive: () => boolean,
      getRevision: () => number,
      currentRevision: number,
    ) => {
      setSession(nextSession);
      setIsLoading(true);
      syncStoreLoading(true);

      // Jika belum login, kosongkan data user.
      if (!nextSession?.user) {
        if (!isActive() || getRevision() !== currentRevision) return;

        syncStoreUser(null);
        setIsLoading(false);
        setIsInitialized(true);
        syncStoreInitialized(true);
        syncStoreLoading(false);
        return;
      }

      try {
        // Ambil profil berdasarkan ID dari Supabase Auth.
        const profile = await userRepository.getById(nextSession.user.id);

        if (!isActive() || getRevision() !== currentRevision) return;

        syncStoreUser(profile);
      } catch (error) {
        if (!isActive() || getRevision() !== currentRevision) return;

        console.error("[MedicQ Auth] Gagal mengambil profil:", error);

        syncStoreUser(null);
      } finally {
        if (isActive() && getRevision() === currentRevision) {
          setIsLoading(false);
          setIsInitialized(true);
          syncStoreInitialized(true);
          syncStoreLoading(false);
        }
      }
    },
    [syncStoreUser, syncStoreLoading, syncStoreInitialized],
  );

  useEffect(() => {
    let active = true;
    let revision = 0;

    const isActive = () => active;
    const getRevision = () => revision;

    const runSync = (nextSession: Session | null) => {
      const currentRevision = ++revision;

      void syncSession(nextSession, isActive, getRevision, currentRevision);
    };

    setIsLoading(true);
    syncStoreLoading(true);

    // Dengarkan perubahan session Supabase.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      // Jalankan di luar callback auth untuk menghindari auth lock.
      setTimeout(() => {
        if (active) runSync(nextSession);
      }, 0);
    });

    // Pulihkan session ketika aplikasi pertama kali dibuka.
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;

        if (error) {
          console.error(
            "[MedicQ Auth] Gagal memulihkan session:",
            error.message,
          );
        }

        runSync(data.session ?? null);
      })
      .catch((error) => {
        if (!active) return;

        console.error("[MedicQ Auth] Session error:", error);

        runSync(null);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [syncSession, syncStoreLoading]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      session,
      isLoading,
      isInitialized,
    }),
    [user, session, isLoading, isInitialized],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Hook untuk mengakses authentication di seluruh aplikasi.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth harus digunakan di dalam AuthProvider.");
  }

  return context;
}

// Default export untuk memastikan import provider konsisten.
export default AuthProvider;
