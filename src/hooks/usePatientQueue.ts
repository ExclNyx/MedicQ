import * as Network from 'expo-network';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAppLifecycle } from '@/hooks/useAppLifecycle';
import { getFirebaseErrorMessage } from '@/services/errorMessages';
import { queueRepository } from '@/services/queue.repository';
import { queueService } from '@/services/queue.service';
import { registrationRepository } from '@/services/registration.repository';
import type { QueueModel, RegistrationModel } from '@/types';

// Satu rangkaian listener untuk seluruh stack pasien. Layout diberi key berdasarkan UID.
export function usePatientSubscription(patientId: string) {
  const [myRegistration, setRegistration] = useState<RegistrationModel | null>();
  const [myQueue, setQueue] = useState<QueueModel | null>();
  const [serviceQueues, setQueues] = useState<QueueModel[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useAppLifecycle({ onForeground: retry });

  useEffect(() => {
    let offline = false;
    const subscription = Network.addNetworkStateListener(state => {
      const online = state.isConnected === true && state.isInternetReachable !== false;
      if (offline && online) retry();
      offline = !online;
    });
    return () => subscription.remove();
  }, [retry]);

  useEffect(() => {
    let current = true;
    const stop = registrationRepository.listenPatientToday(patientId, registration => {
      if (!current) return;
      setRegistration(registration);
      setError(null);
    }, err => {
      if (current) setError(getFirebaseErrorMessage(err));
    });
    return () => { current = false; stop(); };
  }, [patientId, revision]);

  const queueId = myRegistration?.status === 'CANCELLED' ? null : myRegistration?.queueId;
  const serviceId = queueId ? myRegistration?.serviceId : null;
  const [queueError, setQueueError] = useState<string | null>(null);
  useEffect(() => {
    if (!queueId) return;
    return queueRepository.listenById(queueId, queue => {
      setQueue(queue);
      setQueueError(queue ? null : 'Nomor belum ditemukan. Coba lagi atau hubungi petugas.');
    }, err => setQueueError(getFirebaseErrorMessage(err)));
  }, [queueId, revision]);

  useEffect(() => {
    if (!serviceId) return;
    return queueRepository.listenPublicByService(serviceId, queues => {
      setQueues(queues);
      setPublicError(null);
    }, err => setPublicError(getFirebaseErrorMessage(err)));
  }, [serviceId, revision]);

  const mine = myQueue?.id === queueId ? myQueue ?? null : null;
  const stats = useMemo(() => {
    const active = serviceQueues.filter(queue => queue.serviceId === serviceId);
    const position = mine && active.some(queue => queue.id === mine.id)
      ? queueService.calculatePosition(active, mine.id, mine.sequenceNumber)
      : null;
    const aheadQueues = mine ? active.filter(queue =>
      queue.id !== mine.id &&
      (queue.queueOrder ?? queue.sequenceNumber) < (mine.queueOrder ?? mine.sequenceNumber)
    ).slice(0, 3) : [];
    const currentServing = active.find(queue => queue.status === 'CALLED' || queue.status === 'SERVING') ?? null;
    return { serviceQueues: active, position, aheadQueues, currentServing };
  }, [mine, serviceQueues, serviceId]);

  return {
    ...stats,
    myRegistration,
    myQueue: mine,
    hasAccess: Boolean(queueId),
    isLoading: !queueError && Boolean(queueId) && !mine,
    registrationError: error,
    error: queueError ?? publicError,
    retry,
  };
}

export const PatientQueueContext = createContext<ReturnType<typeof usePatientSubscription> | null>(null);

export function usePatientQueue() {
  const queue = useContext(PatientQueueContext);
  if (!queue) throw new Error('Gunakan usePatientQueue di area pasien.');
  return queue;
}
