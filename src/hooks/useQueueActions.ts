import { getFirebaseErrorMessage } from '@/services/errorMessages';
import { useRef } from 'react';
import { Alert, Platform } from 'react-native';
import { queueService } from '@/services/queue.service';
import type { QueueModel } from '@/types';

function notify(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(title + '\n' + message);
  else Alert.alert(title, message);
}

/**
 * Aksi petugas pada antrean satu poli: panggil berikutnya, panggil ulang,
 * lewati (no-show), dan selesai. Dipakai dashboard dan halaman modul petugas
 * supaya logikanya hanya ada di satu tempat.
 *
 * @param serviceId      poli yang sedang dipilih
 * @param currentServing pasien yang sedang dipanggil (null/undefined bila belum ada)
 */
export function useQueueActions(serviceId: string, currentServing?: QueueModel | null) {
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
      const next = await queueService.callNext(serviceId);
      // Push "Giliran Anda" dikirim server (Cloud Function notifyQueueCalled).
      if (!next) notify('Antrean kosong', 'Tidak ada pasien yang sedang menunggu.');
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
