import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { Collections, db, getTodayString } from '@/services/firebase';
import { getServiceById, getServiceCode } from '@/constants/poli-options';
import { VisitConflictError } from '@/services/errorMessages';
import { QueueModel } from '@/types';
import { queueRepository } from '@/services/queue.repository';

export interface AssignQueueInput {
  registrationId: string;
  staffId: string;
  complaints: string[];
  complaintNote: string;
  serviceId: string;
  serviceName: string;
}

export class QueueService {
  async assignQueue(input: AssignQueueInput): Promise<QueueModel> {
    const today = getTodayString();
    const code = getServiceCode(input.serviceId);
    const queueRef = doc(collection(db, Collections.QUEUES));
    const regRef = doc(db, Collections.REGISTRATIONS, input.registrationId);
    const counter = doc(db, Collections.QUEUE_COUNTERS, input.serviceId + '_' + today);

    // Firestore mengulang transaksi bila petugas lain mengubah kunjungan atau nomor.
    const queueId = await runTransaction(db, async tx => {
      const registration = (await tx.get(regRef)).data();
      if (!registration || registration.visitDate !== today) throw new VisitConflictError();
      if (registration.status === 'QUEUED' && registration.queueId && registration.serviceId === input.serviceId) {
        return registration.queueId as string;
      }
      if (registration.status !== 'VERIFIED' || registration.queueId) throw new VisitConflictError();

      const lastNumber = (await tx.get(counter)).data()?.lastNumber ?? 0;
      if (!Number.isSafeInteger(lastNumber) || lastNumber < 0) throw new Error('Nomor terakhir tidak valid.');
      const sequenceNumber = lastNumber + 1;
      const queueNumber = code + '-' + String(sequenceNumber).padStart(3, '0');
      tx.set(counter, { serviceId: input.serviceId, date: today, lastNumber: sequenceNumber }, { merge: true });
      tx.set(queueRef, {
        queueNumber,
        patientId: registration.patientId,
        patientName: registration.patientName,
        serviceId: input.serviceId,
        serviceName: input.serviceName,
        registrationId: input.registrationId,
        visitDate: today,
        status: 'WAITING',
        sequenceNumber,
        queueOrder: sequenceNumber,
        skipCount: 0,
        callCount: 0,
        calledAt: null,
        servedAt: null,
        completedAt: null,
        lastSkippedAt: null,
        createdAt: serverTimestamp(),
      });
      tx.update(regRef, {
        status: 'QUEUED',
        queueId: queueRef.id,
        staffId: input.staffId,
        complaints: input.complaints,
        complaintNote: input.complaintNote,
        serviceId: input.serviceId,
        serviceName: input.serviceName,
        updatedAt: serverTimestamp(),
      });
      return queueRef.id;
    });
    const queue = await queueRepository.getById(queueId);
    if (!queue) throw new VisitConflictError();
    return queue;
  }

  /**
   * Memanggil antrean berikutnya.
   * Tidak perlu klik "mulai melayani" lagi.
   * Nomor aktif sebelumnya otomatis COMPLETED ketika nomor baru dipanggil.
   */
  async callQueue(queueId: string, serviceId: string): Promise<QueueModel> {
    const targetRef = doc(db, Collections.QUEUES, queueId);
    const serviceRef = doc(db, Collections.SERVICES, serviceId);
    const service = getServiceById(serviceId);
    await runTransaction(db, async tx => {
      const target = (await tx.get(targetRef)).data();
      if (!target || target.serviceId !== serviceId || target.visitDate !== getTodayString() || target.status !== 'WAITING') {
        throw new VisitConflictError();
      }
      // Dokumen poli menyimpan satu nomor aktif. Tulis semua perubahan sekaligus.
      const previousId = (await tx.get(serviceRef)).data()?.currentServingQueueId;
      if (previousId && previousId !== queueId) {
        const previousRef = doc(db, Collections.QUEUES, previousId);
        const previous = (await tx.get(previousRef)).data();
        if (previous?.serviceId === serviceId && previous.visitDate === target.visitDate &&
            (previous.status === 'CALLED' || previous.status === 'SERVING')) {
          tx.update(previousRef, { status: 'COMPLETED', completedAt: serverTimestamp() });
          if (previous.registrationId) {
            tx.update(doc(db, Collections.REGISTRATIONS, previous.registrationId), {
              status: 'COMPLETED', updatedAt: serverTimestamp(),
            });
          }
        }
      }
      tx.update(targetRef, {
        status: 'CALLED', calledAt: serverTimestamp(), callCount: (target.callCount ?? 0) + 1,
      });
      tx.set(serviceRef, {
        id: serviceId,
        name: service?.name ?? target.serviceName,
        code: service?.code ?? getServiceCode(serviceId),
        isActive: true,
        currentServing: target.queueNumber,
        currentServingQueueId: queueId,
      }, { merge: true });
    });
    return (await queueRepository.getById(queueId))!;
  }

  async callNext(serviceId: string): Promise<QueueModel | null> {
    const next = await queueRepository.getNextWaiting(serviceId);
    if (!next) return null;
    return this.callQueue(next.id, serviceId);
  }

  /**
   * No-show tidak mengambil nomor baru.
   * Nomor yang sedang dipanggil dikembalikan ke status WAITING dan ditempatkan
   * di belakang semua pasien yang masih menunggu.
   */
  async skipQueue(queueId: string): Promise<QueueModel> {
    const queue = await queueRepository.getById(queueId);
    if (!queue) throw new Error('Antrean tidak ditemukan.');
    if (queue.status !== 'CALLED' && queue.status !== 'SERVING') {
      throw new Error('Hanya nomor yang sedang dipanggil yang bisa dilewati.');
    }

    const activeQueues = await queueRepository.listActiveByServiceToday(queue.serviceId);
    const maxQueueOrder = activeQueues.reduce(
      (max, item) => Math.max(max, item.queueOrder ?? item.sequenceNumber),
      0,
    );

    await this.updateActive(queueId, queue.serviceId, 'skip', maxQueueOrder + 1);
    return (await queueRepository.getById(queueId))!;
  }

  async recallQueue(queueId: string, serviceId: string): Promise<void> {
    await this.updateActive(queueId, serviceId, 'recall');
  }

  async completeQueue(queueId: string, serviceId: string): Promise<void> {
    await this.updateActive(queueId, serviceId, 'complete');
  }

  private async updateActive(queueId: string, serviceId: string, action: 'recall' | 'complete' | 'skip', nextOrder?: number) {
    const queueRef = doc(db, Collections.QUEUES, queueId);
    const serviceRef = doc(db, Collections.SERVICES, serviceId);
    await runTransaction(db, async tx => {
      const queue = (await tx.get(queueRef)).data();
      const currentId = (await tx.get(serviceRef)).data()?.currentServingQueueId;
      if (!queue || queue.serviceId !== serviceId || queue.visitDate !== getTodayString() ||
          !['CALLED', 'SERVING'].includes(queue.status) || (currentId && currentId !== queueId)) {
        throw new VisitConflictError();
      }
      if (action === 'recall') {
        tx.update(queueRef, { status: 'CALLED', calledAt: serverTimestamp(), callCount: (queue.callCount ?? 0) + 1 });
        tx.set(serviceRef, { currentServing: queue.queueNumber, currentServingQueueId: queueId }, { merge: true });
        return;
      }
      if (action === 'skip') {
        tx.update(queueRef, {
          status: 'WAITING',
          queueOrder: Math.max(nextOrder ?? 0, (queue.queueOrder ?? queue.sequenceNumber) + 1),
          skipCount: (queue.skipCount ?? 0) + 1,
          lastSkippedAt: serverTimestamp(),
        });
      } else {
        tx.update(queueRef, { status: 'COMPLETED', completedAt: serverTimestamp() });
        if (queue.registrationId) {
          tx.update(doc(db, Collections.REGISTRATIONS, queue.registrationId), {
            status: 'COMPLETED', updatedAt: serverTimestamp(),
          });
        }
      }
      tx.set(serviceRef, { currentServing: null, currentServingQueueId: null }, { merge: true });
    });
  }

  calculatePosition(queues: QueueModel[], myQueueId: string, mySequenceNumber: number): number {
    const mine = queues.find((q) => q.id === myQueueId);
    if (!mine) return 0;

    const mineOrder = mine.queueOrder ?? mySequenceNumber;
    return queues.filter((q) => {
      const order = q.queueOrder ?? q.sequenceNumber;
      return q.id !== myQueueId && order < mineOrder &&
        (q.status === 'WAITING' || q.status === 'CALLED' || q.status === 'SERVING');
    }).length;
  }
}

export const queueService = new QueueService();
