/**
 * Lapisan async untuk layar antrean REST demo.
 * Operasi async ini menggunakan Supabase PostgreSQL melalui repository dan service MedicQ.
 */
import { supabase } from '@/lib/supabase';
import { getTodayString } from '@/lib/date';
import { getServiceById } from '@/constants/poli-options';
import { queueRepository } from '@/services/queue.repository';
import { registrationRepository } from '@/services/registration.repository';
import { queueService } from '@/services/queue.service';
import type { QueueModel, QueueStatus } from '@/types';

export interface CreateQueueInput {
  patientName: string;
  serviceId: string;
}

export async function fetchQueues(serviceId: string): Promise<QueueModel[]> {
  return queueRepository.listAllByServiceToday(serviceId);
}

export async function createQueue({ patientName, serviceId }: CreateQueueInput): Promise<QueueModel> {
  const name = patientName.trim();
  if (!name) throw new Error('Nama pasien wajib diisi.');
  const service = getServiceById(serviceId);
  if (!service) throw new Error('Poli tidak dikenal.');

  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) throw new Error('Belum login. Silakan login kembali.');
  const now = new Date();
  const patientId = `manual_${now.getTime()}`;
  const registrationId = await registrationRepository.create({
    patientId,
    patientName: name,
    visitDate: getTodayString(),
    status: 'VERIFIED',
    complaints: [],
    complaintNote: '',
    serviceId,
    serviceName: service.name,
    queueId: null,
    staffId: authData.user.id,
    isManual: true,
  });
  return queueService.assignQueue({ registrationId, patientId, patientName: name, serviceId, serviceName: service.name });
}

export async function updateQueueStatus(queue: QueueModel, status: QueueStatus): Promise<QueueModel> {
  if (status === 'CALLED') return queueService.callQueue(queue.id, queue.serviceId);
  if (status === 'COMPLETED') {
    await queueService.completeQueue(queue.id, queue.serviceId);
  } else if (status === 'WAITING' && (queue.status === 'CALLED' || queue.status === 'SERVING')) {
    return queueService.skipQueue(queue.id);
  } else {
    await queueRepository.updateStatus(queue.id, status);
  }
  const updated = await queueRepository.getById(queue.id);
  if (!updated) throw new Error('Antrean tidak ditemukan setelah diperbarui.');
  return updated;
}
