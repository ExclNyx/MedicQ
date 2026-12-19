import { useFocusEffect } from 'expo-router';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useCallback, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { getFirebaseErrorMessage } from '@/services/errorMessages';
import { Collections, db, fromFirestore } from '@/services/firebase';
import { queueRepository } from '@/services/queue.repository';
import { registrationRepository } from '@/services/registration.repository';
import type { QueueModel, RegistrationModel, ServiceModel } from '@/types';

function showError(error: Error) {
  Alert.alert('Data belum dapat dimuat', getFirebaseErrorMessage(error));
}

export function useStaffQueue(serviceId: string) {
  const [pendingRegistrations, setPending] = useState<RegistrationModel[]>([]);
  const [verifiedRegistrations, setVerified] = useState<RegistrationModel[]>([]);
  const [services, setServices] = useState<ServiceModel[]>([]);
  const [queues, setQueues] = useState<QueueModel[]>([]);

  useFocusEffect(useCallback(() => {
    const stopPending = registrationRepository.listenPending(setPending, error => {
      setPending([]);
      showError(error);
    });
    const stopVerified = registrationRepository.listenVerified(setVerified, error => {
      setVerified([]);
      showError(error);
    });
    const activeServices = query(collection(db, Collections.SERVICES), where('isActive', '==', true));
    const stopServices = onSnapshot(activeServices, snapshot => {
      setServices(snapshot.docs.map(document => ({
        ...fromFirestore(document.data()), id: document.id,
      } as ServiceModel)));
    }, error => {
      setServices([]);
      showError(error);
    });
    return () => {
      stopPending();
      stopVerified();
      stopServices();
    };
  }, []));

  useFocusEffect(useCallback(() => {
    return queueRepository.listenAllByServiceToday(serviceId, setQueues, error => {
      setQueues([]);
      showError(error);
    });
  }, [serviceId]));

  const stats = useMemo(() => {
    // Saat berganti poli jangan tampilkan nomor lama sebelum snapshot pertama tiba.
    const staffServiceQueues = queues.filter(queue => queue.serviceId === serviceId);
    return {
      staffServiceQueues,
      currentServing: staffServiceQueues.find(queue => queue.status === 'CALLED' || queue.status === 'SERVING'),
      waitingQueues: staffServiceQueues.filter(queue => queue.status === 'WAITING'),
      completedQueues: staffServiceQueues.filter(queue => queue.status === 'COMPLETED' || queue.status === 'SKIPPED'),
    };
  }, [queues, serviceId]);

  return { ...stats, pendingRegistrations, verifiedRegistrations, services };
}
