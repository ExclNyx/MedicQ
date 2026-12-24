import { useEffect, useRef } from "react";
import type { NotificationResponse } from "expo-notifications";
import { router, useRootNavigationState } from "expo-router";
import { useAuthStore } from "@/hooks/useAuthStore";
import { nativeNotifications, rememberCall } from "@/services/push";
import { create } from "zustand";

export const useNotificationEvents = create<{ received: number }>(() => ({ received: 0 }));

export function useNotificationRouting() {
  const ready = Boolean(useRootNavigationState()?.key);
  const initialized = useAuthStore(s => s.isInitialized);
  const last = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const subscriptions: { remove(): void }[] = [];
    void nativeNotifications().then(api => {
      if (!api || !active) return;
      subscriptions.push(api.addNotificationReceivedListener(() => {
        useNotificationEvents.setState({ received: Date.now() });
      }));
      if (!ready || !initialized) return;

      function open(response: NotificationResponse) {
        const { request, date } = response.notification;
        const key = request.identifier + ":" + date;
        if (!active || last.current === key) return;
        last.current = key;
        api?.clearLastNotificationResponse();
        const { user } = useAuthStore.getState();
        const data = request.content.data;
        rememberCall(data?.event);
        if (user?.role !== "patient" || (data?.owner && data.owner !== user.uid)) {
          router.replace("/");
          return;
        }
        // Hanya rute pasien yang dikenali, jangan buka URL bebas dari payload.
        switch (data?.screen) {
          case "queue-status": router.navigate("/(patient)/queue-status"); break;
          case "history": router.navigate("/(patient)/history"); break;
          case "notifications": router.navigate("/(auth)/notifications"); break;
          case "patient-access": router.navigate("/(auth)/patient-access"); break;
          default: router.navigate("/(patient)/home");
        }
      }

      subscriptions.push(api.addNotificationResponseReceivedListener(open));
      const initial = api.getLastNotificationResponse();
      if (initial) open(initial);
    }).catch(() => console.warn("[MedicQ] Listener notifikasi tidak tersedia."));
    return () => {
      active = false;
      subscriptions.forEach(subscription => subscription.remove());
    };
  }, [initialized, ready]);
}
