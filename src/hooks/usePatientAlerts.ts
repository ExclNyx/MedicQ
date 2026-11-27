import { useEffect } from 'react';

import { useQueueStore } from '@/hooks/useQueueStore';
import { notificationService } from '@/services/notification.service';
import type { QueueModel } from '@/types';

/**
 * PRD F-P06 — notifikasi + haptics untuk pasien.
 *
 *  - Nomor tepat di depan pasien sedang dipanggil  -> warning haptics.
 *  - Nomor pasien dipanggil (atau dipanggil ulang) -> success haptics + notifikasi.
 *
 * Setiap kejadian punya kunci unik yang disimpan di store (lastNotifiedEvent),
 * sehingga event Supabase Realtime yang berulang atau pindah layar tidak memicu
 * getaran dua kali.
 */
export function usePatientAlerts(
  myQueue: QueueModel | null,
  position: number | null,
  aheadQueues: QueueModel[],
) {
  const lastNotifiedEvent = useQueueStore((state) => state.lastNotifiedEvent);
  const setLastNotifiedEvent = useQueueStore((state) => state.setLastNotifiedEvent);

  useEffect(() => {
    void notificationService.prepare();
  }, []);

  useEffect(() => {
    if (!myQueue) return;

    const nextAhead = aheadQueues[0];
    const aheadIsBeingCalled =
      position === 1 &&
      nextAhead !== undefined &&
      (nextAhead.status === 'CALLED' || nextAhead.status === 'SERVING');

    let event: string | null = null;
    if (myQueue.status === 'CALLED' || myQueue.status === 'SERVING') {
      event = `called_${myQueue.id}_${myQueue.callCount ?? 0}`;
    } else if (myQueue.status === 'WAITING' && aheadIsBeingCalled) {
      event = `ahead_${myQueue.id}_${nextAhead.id}_${nextAhead.callCount ?? 0}`;
    }

    if (!event || event === lastNotifiedEvent) return;
    setLastNotifiedEvent(event);

    if (event.startsWith('called_')) {
      void notificationService.vibrate('called');
      void notificationService.showLocalNotification(
        'Giliran Anda!',
        `Nomor ${myQueue.queueNumber} dipanggil. Segera menuju ${myQueue.serviceName}.`,
      );
    } else {
      void notificationService.vibrate('warning');
      void notificationService.showLocalNotification(
        'Hampir giliran Anda',
        `Nomor ${nextAhead.queueNumber} sedang dipanggil. Anda berikutnya, bersiaplah.`,
      );
    }
  }, [myQueue, position, aheadQueues, lastNotifiedEvent, setLastNotifiedEvent]);
}
