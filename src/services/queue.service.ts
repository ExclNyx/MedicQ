import { getTodayString } from '@/lib/date';
import { getServiceById, getServiceCode } from '@/constants/poli-options';
import type { QueueModel } from '@/types';
import { queueRepository } from '@/services/queue.repository';
import { registrationRepository } from '@/services/registration.repository';

export interface AssignQueueInput {
  registrationId: string;
  patientId: string;
  patientName: string;
  serviceId: string;
  serviceName: string;
}

export class QueueService {
  async assignQueue(input: AssignQueueInput): Promise<QueueModel> {
    const today = getTodayString();
    const sequenceNumber = await queueRepository.getNextNumber(input.serviceId, today);
    const queueNumber = `${getServiceCode(input.serviceId)}-${String(sequenceNumber).padStart(3, '0')}`;
    const queueId = await queueRepository.create({
      queueNumber, patientId: input.patientId, patientName: input.patientName,
      serviceId: input.serviceId, serviceName: input.serviceName, registrationId: input.registrationId,
      visitDate: today, status: 'WAITING', sequenceNumber, queueOrder: sequenceNumber,
      skipCount: 0, callCount: 0, calledAt: null, servedAt: null, completedAt: null, lastSkippedAt: null,
    });
    await registrationRepository.updateStatus(input.registrationId, 'QUEUED', {
      queueId, serviceId: input.serviceId, serviceName: input.serviceName,
    });
    const created = await queueRepository.getById(queueId);
    if (!created) throw new Error('Antrean berhasil dibuat tetapi tidak dapat dibaca kembali.');
    return created;
  }

  async callQueue(queueId: string, serviceId: string): Promise<QueueModel> {
    const target = await queueRepository.getById(queueId);
    if (!target) throw new Error('Antrean tidak ditemukan.');
    if (target.serviceId !== serviceId) throw new Error('Antrean tidak sesuai dengan poli yang dipilih.');
    if (!['WAITING', 'CALLED', 'SERVING'].includes(target.status)) throw new Error('Antrean ini sudah selesai atau tidak aktif.');

    const all = await queueRepository.listAllByServiceToday(serviceId);
    const current = all.filter((item) => item.id !== queueId && (item.status === 'CALLED' || item.status === 'SERVING'));
    for (const item of current) {
      await queueRepository.updateStatus(item.id, 'COMPLETED');
      if (item.registrationId) await registrationRepository.updateStatus(item.registrationId, 'COMPLETED');
    }
    await queueRepository.updateStatus(queueId, 'CALLED', { callCount: (target.callCount ?? 0) + 1 });
    await queueRepository.updateServiceServing(serviceId, target.queueNumber, queueId);
    const updated = await queueRepository.getById(queueId);
    if (!updated) throw new Error('Status antrean tidak dapat dimuat ulang.');
    return updated;
  }

  async callNext(serviceId: string): Promise<QueueModel | null> {
    const next = await queueRepository.getNextWaiting(serviceId);
    return next ? this.callQueue(next.id, serviceId) : null;
  }

  async skipQueue(queueId: string): Promise<QueueModel> {
    const queue = await queueRepository.getById(queueId);
    if (!queue) throw new Error('Antrean tidak ditemukan.');
    if (queue.status !== 'CALLED' && queue.status !== 'SERVING') throw new Error('Hanya nomor yang sedang dipanggil yang bisa dilewati.');
    const activeQueues = await queueRepository.listActiveByServiceToday(queue.serviceId);
    const maxOrder = activeQueues.reduce((max, item) => Math.max(max, item.queueOrder ?? item.sequenceNumber), 0);
    await queueRepository.updateStatus(queueId, 'WAITING', {
      queueOrder: Math.max(maxOrder + 1, (queue.queueOrder ?? queue.sequenceNumber) + 1),
      skipCount: (queue.skipCount ?? 0) + 1,
      lastSkippedAt: new Date().toISOString(),
    });
    await queueRepository.updateServiceServing(queue.serviceId, null, null);
    const updated = await queueRepository.getById(queueId);
    if (!updated) throw new Error('Antrean yang dilewati tidak dapat dimuat ulang.');
    return updated;
  }

  async recallQueue(queueId: string, serviceId: string): Promise<void> {
    const queue = await queueRepository.getById(queueId);
    if (!queue) throw new Error('Antrean tidak ditemukan.');
    if (queue.serviceId !== serviceId) throw new Error('Antrean tidak sesuai dengan poli.');
    if (queue.status !== 'CALLED' && queue.status !== 'SERVING') throw new Error('Hanya pasien yang sedang dipanggil yang dapat dipanggil ulang.');
    await queueRepository.updateStatus(queueId, 'CALLED', { callCount: (queue.callCount ?? 0) + 1 });
    await queueRepository.updateServiceServing(serviceId, queue.queueNumber, queueId);
  }

  async serveQueue(queueId: string, serviceId: string): Promise<void> {
    const queue = await queueRepository.getById(queueId);
    if (!queue) throw new Error('Antrean tidak ditemukan.');
    await queueRepository.updateStatus(queueId, 'SERVING', { callCount: (queue.callCount ?? 0) + 1 });
    await queueRepository.updateServiceServing(serviceId, queue.queueNumber, queueId);
  }

  async completeQueue(queueId: string, serviceId: string): Promise<void> {
    const queue = await queueRepository.getById(queueId);
    if (!queue) throw new Error('Antrean tidak ditemukan.');
    await queueRepository.updateStatus(queueId, 'COMPLETED');
    await queueRepository.updateServiceServing(serviceId, null, null);
    if (queue.registrationId) await registrationRepository.updateStatus(queue.registrationId, 'COMPLETED');
  }

  calculatePosition(queues: QueueModel[], myQueueId: string, mySequenceNumber: number): number {
    const mine = queues.find((queue) => queue.id === myQueueId);
    if (!mine) return 0;
    const mineOrder = mine.queueOrder ?? mySequenceNumber;
    return queues.filter((queue) => queue.id !== myQueueId && (queue.queueOrder ?? queue.sequenceNumber) < mineOrder &&
      ['WAITING', 'CALLED', 'SERVING'].includes(queue.status)).length;
  }
}

export const queueService = new QueueService();
