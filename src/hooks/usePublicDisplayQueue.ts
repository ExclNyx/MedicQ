import { useEffect, useMemo, useState } from 'react';
import { queueRepository } from '@/services/queue.repository';
import type { QueueModel, ServiceModel } from '@/types';

/**
 * Listener khusus papan TV. Hanya membaca queue_public yang tidak menyimpan
 * nama, NIK, patientId, maupun registrationId sehingga aman untuk layar publik.
 */
export function usePublicDisplayQueue(serviceId: string) {
  const [services, setServices] = useState<ServiceModel[]>([]);
  const [queues, setQueues] = useState<QueueModel[]>([]);

  useEffect(() => {
    const servicesUnsubscribe = queueRepository.listenServices(setServices, (error) => {
      console.warn('[MedicQ] Daftar poli untuk display gagal dimuat:', error.message);
    });
    const queuesUnsubscribe = queueRepository.listenByService(serviceId, setQueues, (error) => {
      console.warn('[MedicQ] Ringkasan antrean display gagal dimuat:', error.message);
    });

    return () => {
      servicesUnsubscribe();
      queuesUnsubscribe();
    };
  }, [serviceId]);

  const service = useMemo(
    () => services.find((item) => item.id === serviceId) ?? null,
    [services, serviceId],
  );
  const currentServing = useMemo(
    () => queues.find((item) => item.status === 'CALLED' || item.status === 'SERVING') ?? null,
    [queues],
  );
  const waitingQueues = useMemo(
    () => queues.filter((item) => item.status === 'WAITING'),
    [queues],
  );

  return { services, service, queues, currentServing, waitingQueues };
}
