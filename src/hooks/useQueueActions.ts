import { getFirebaseErrorMessage } from '@/services/errorMessages';
import { useRef } from 'react';
import { Alert, Platform } from 'react-native';
import { queueService } from '@/services/queue.service';
import type { QueueModel } from '@/types';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(title + '\n' + message);
  else Alert.alert(title, message);
}

/** Cegah dua aksi berjalan bersamaan selama transaksi antrean berlangsung. */
export function useQueueActions(serviceId: string, currentServing?: QueueModel, nextQueue?: QueueModel) {
  const busy = useRef(false);
  const run = async (errorTitle: string, action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try {
      await action();
    } catch (e) {
      notify(errorTitle, getFirebaseErrorMessage(e));
    } finally {
      busy.current = false;
    }
  };

  const callNext = () =>
    run('Gagal memanggil', async () => {
      // Panggil hanya nomor yang terlihat saat tombol ditekan.
      if (nextQueue) await queueService.callQueue(nextQueue.id, serviceId);
    });

  const recall = () =>
    run('Gagal memanggil ulang', async () => {
      if (currentServing) {
        await queueService.recallQueue(currentServing.id, serviceId);
      }
    });

  const skip = () =>
    run('Gagal melewati antrean', async () => {
      if (currentServing) await queueService.skipQueue(currentServing.id);
    });

  const complete = () =>
    run('Gagal menyelesaikan antrean', async () => {
      if (currentServing) await queueService.completeQueue(currentServing.id, serviceId);
    });

  return { callNext, recall, skip, complete };
}
