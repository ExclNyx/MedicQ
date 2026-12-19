import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { RestError, createQueue, fetchQueues, updateQueueStatus } from '@/services/queue.rest';
import type { QueueModel, QueueStatus } from '@/types';

function messageOf(error: unknown): string {
  return error instanceof RestError ? error.message : 'Terjadi kesalahan tak terduga.';
}

export function useAsyncQueues(serviceId: string) {
  const [queues, setQueues] = useState<QueueModel[]>([]);
  const [loadedService, setLoadedService] = useState<string>();
  const loading = loadedService !== serviceId;
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetchQueues(serviceId, signal)
      .then(data => {
        if (signal.aborted) return;
        setQueues(data);
        setError(null);
      })
      .catch(err => {
        if (signal.aborted) return;
        setQueues(previous => previous.filter(item => item.serviceId === serviceId));
        setError(messageOf(err));
      })
      .finally(() => {
        if (signal.aborted) return;
        setLoadedService(serviceId);
        setRefreshing(false);
      });
    return () => controller.abort();
  }, [serviceId, revision]);

  const refresh = useCallback(() => {
    if (saving || busyId || loading || refreshing) return;
    setRefreshing(true);
    setError(null);
    setRevision(value => value + 1);
  }, [saving, busyId, loading, refreshing]);

  // 03: POST nomor antrean baru. Mengembalikan true bila berhasil.
  const addQueue = useCallback(
    async (patientName: string): Promise<boolean> => {
      if (saving || busyId || refreshing || loading) return false;
      if (!patientName.trim()) {
        Alert.alert('Nama kosong', 'Isi nama pasien terlebih dahulu.');
        return false;
      }
      setSaving(true);
      try {
        const created = await createQueue({ patientName, serviceId });
        setQueues((prev) => [...prev, created]);
        Alert.alert('Berhasil', `Nomor antrean ${created.queueNumber} dibuat untuk ${created.patientName}.`);
        return true;
      } catch (e) {
        Alert.alert('Gagal menambah antrean', messageOf(e));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [serviceId, saving, busyId, refreshing, loading],
  );

  // 04: PATCH status; UI diperbarui setelah server menjawab sukses.
  const changeStatus = useCallback(async (queue: QueueModel, status: QueueStatus) => {
    if (saving || busyId || refreshing || loading) return;
    setBusyId(queue.id);
    try {
      const updated = await updateQueueStatus(queue, status);
      setQueues((prev) => prev.map((item) => (item.id === queue.id ? updated : item)));
    } catch (e) {
      Alert.alert('Gagal mengubah status', messageOf(e));
    } finally {
      setBusyId(null);
    }
  }, [saving, busyId, refreshing, loading]);

  return { queues, loading, refreshing, saving, busyId, error, refresh, addQueue, changeStatus };
}
