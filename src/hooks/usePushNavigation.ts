import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { getNotifications } from '@/services/push.service';

/** Whitelist tujuan: nilai `data.screen` dari payload dipetakan ke route yang dikenal. */
const ROUTES: Record<string, string> = {
  'queue-status': '/(patient)/queue-status',
  history: '/(patient)/history',
  home: '/(patient)/home',
};

/**
 * Task 03: tangani tap pada notifikasi. Baca payload `data.screen`, lalu buka halamannya.
 * Mencakup aplikasi di foreground/background (listener) dan terminated (last response).
 * Route (patient) tetap dijaga layout-nya, jadi pengguna tanpa antrean diarahkan balik.
 */
export function usePushNavigation() {
  const router = useRouter();

  useEffect(() => {
    const N = getNotifications();
    if (!N) return;

    const open = (response: { notification: { request: { content: { data?: unknown } } } }) => {
      const data = response.notification.request.content.data as { screen?: unknown } | undefined;
      const path = typeof data?.screen === 'string' ? ROUTES[data.screen] : undefined;
      if (path) router.push(path as never);
    };

    const subscription = N.addNotificationResponseReceivedListener(open);
    const last = N.getLastNotificationResponse();
    if (last) open(last);
    return () => subscription.remove();
  }, [router]);
}
