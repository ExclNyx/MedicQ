import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { getFirebaseErrorMessage } from '@/services/errorMessages';
import { queueRepository } from '@/services/queue.repository';
import { registrationRepository } from '@/services/registration.repository';
import type { QueueModel, RegistrationModel } from '@/types';

type Feed<T> = (receive: (rows: T[]) => void, fail: (error: Error) => void) => () => void;
const pending: Feed<RegistrationModel> = (receive, fail) => registrationRepository.listenPending(receive, fail);
const verified: Feed<RegistrationModel> = (receive, fail) => registrationRepository.listenVerified(receive, fail);

function useFeed<T>(listen: Feed<T> | null, revision: number) {
  const [state, setState] = useState<{ source: Feed<T>; revision: number; rows: T[]; error?: string }>();
  useFocusEffect(useCallback(() => {
    if (!listen) return;
    let active = true;
    setState(undefined);
    const stop = listen(rows => {
      if (active) setState({ source: listen, revision, rows });
    }, error => {
      if (active) setState({ source: listen, revision, rows: [], error: getFirebaseErrorMessage(error) });
    });
    return () => { active = false; stop(); };
  }, [listen, revision]));
  return !listen || state?.source !== listen || state.revision !== revision ? undefined : state;
}

export function useStaffQueue(serviceId: string, screen = 'dashboard') {
  const [revision, setRevision] = useState(0);
  const dashboard = screen === 'dashboard';
  const queueFeed = useCallback<Feed<QueueModel>>(
    (receive, fail) => queueRepository.listenAllByServiceToday(serviceId, receive, fail),
    [serviceId],
  );
  const needsQueues = dashboard || screen === 'antrian' || screen === 'riwayat';
  const needsPending = dashboard || screen === 'verifikasi-pasien';
  const needsVerified = dashboard || screen === 'keluhan';
  const waiting = useFeed(needsPending ? pending : null, revision);
  const ready = useFeed(needsVerified ? verified : null, revision);
  const queues = useFeed(needsQueues ? queueFeed : null, revision);

  const stats = useMemo(() => {
    const rows = queues?.rows ?? [];
    return {
      staffServiceQueues: rows,
      currentServing: rows.find(row => row.status === 'CALLED' || row.status === 'SERVING'),
      waitingQueues: rows.filter(row => row.status === 'WAITING'),
      completedQueues: rows.filter(row => row.status === 'COMPLETED' || row.status === 'SKIPPED'),
    };
  }, [queues]);

  return {
    ...stats,
    pendingRegistrations: waiting?.rows ?? [],
    verifiedRegistrations: ready?.rows ?? [],
    pendingLoaded: !!waiting && !waiting.error,
    verifiedLoaded: !!ready && !ready.error,
    queuesLoaded: !!queues && !queues.error,
    loading: (needsQueues && !queues) || (needsPending && !waiting) || (needsVerified && !ready),
    error: waiting?.error ?? ready?.error ?? queues?.error,
    retry: () => setRevision(value => value + 1),
  };
}
