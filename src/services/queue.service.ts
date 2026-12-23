import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  type DocumentData,
  type DocumentReference,
  type Transaction,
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

interface ManualVisit {
  registrationId: string;
  staffId: string;
  patientName: string;
  serviceId: string;
  complaintNote: string;
}

// Tulis ulang hanya kolom papan antrean. Jangan salin objek pasien ke public_queues.
function saveQueue(tx: Transaction, ref: DocumentReference, data: DocumentData, changes?: DocumentData) {
  if (changes) tx.update(ref, changes);
  else tx.set(ref, data);

  const { queueNumber, serviceId, visitDate, status, sequenceNumber, queueOrder, callCount } = { ...data, ...changes };
  tx.set(doc(db, Collections.PUBLIC_QUEUES, ref.id), {
    queueNumber, serviceId, visitDate, status, sequenceNumber, queueOrder: queueOrder ?? sequenceNumber,
    callCount: callCount ?? 0,
  });
}

async function issueNumber(
  tx: Transaction,
  visit: { registrationId: string; patientId: string; patientName: string; serviceId: string; serviceName: string },
  today: string,
) {
  const counter = doc(db, Collections.QUEUE_COUNTERS, visit.serviceId + '_' + today);
  const last = (await tx.get(counter)).data()?.lastNumber ?? 0;
  if (!Number.isSafeInteger(last) || last < 0 || last >= Number.MAX_SAFE_INTEGER) {
    throw new VisitConflictError();
  }
  const sequenceNumber = last + 1;
  const queueNumber = getServiceCode(visit.serviceId) + '-' + String(sequenceNumber).padStart(3, '0');
  const queueRef = doc(collection(db, Collections.QUEUES));
  tx.set(counter, { serviceId: visit.serviceId, date: today, lastNumber: sequenceNumber }, { merge: true });
  saveQueue(tx, queueRef, {
    ...visit, queueNumber, visitDate: today, status: 'WAITING',
    sequenceNumber, queueOrder: sequenceNumber, skipCount: 0, callCount: 0,
    calledAt: null, servedAt: null, completedAt: null, lastSkippedAt: null,
    createdAt: serverTimestamp(),
  });
  return { queueId: queueRef.id, queueNumber };
}

export class QueueService {
  newManualVisitId() {
    return doc(collection(db, Collections.REGISTRATIONS)).id;
  }

  async registerManual(input: ManualVisit): Promise<string> {
    const today = getTodayString();
    const service = getServiceById(input.serviceId);
    const name = input.patientName.trim();
    const complaintNote = input.complaintNote.trim();
    if (!service || !input.staffId || !name || name.length > 160 || complaintNote.length > 500) {
      throw new VisitConflictError();
    }
    const ref = doc(db, Collections.REGISTRATIONS, input.registrationId);
    return runTransaction(db, async tx => {
      // Satu ID per formulir. Pengiriman ulang tidak boleh mengambil nomor kedua.
      const existing = (await tx.get(ref)).data();
      if (existing) {
        if (!existing.isManual || existing.staffId !== input.staffId || existing.visitDate !== today ||
            existing.patientName !== name || existing.serviceId !== service.id ||
            existing.complaintNote !== complaintNote || !existing.queueId || existing.status !== 'QUEUED') {
          throw new VisitConflictError();
        }
        const queue = (await tx.get(doc(db, Collections.QUEUES, existing.queueId))).data();
        if (!queue?.queueNumber || queue.registrationId !== input.registrationId) throw new VisitConflictError();
        return queue.queueNumber;
      }

      const visit = {
        patientId: 'manual_' + input.registrationId, patientName: name,
        serviceId: service.id, serviceName: service.name,
      };
      const ticket = await issueNumber(tx, { ...visit, registrationId: input.registrationId }, today);
      tx.set(ref, {
        ...visit, visitDate: today, status: 'QUEUED', isManual: true,
        staffId: input.staffId, complaints: [], complaintNote, queueId: ticket.queueId,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      return ticket.queueNumber;
    });
  }

  async assignQueue(input: AssignQueueInput): Promise<QueueModel> {
    const today = getTodayString();
    const regRef = doc(db, Collections.REGISTRATIONS, input.registrationId);

    // Firestore mengulang transaksi bila petugas lain mengubah kunjungan atau nomor.
    const queueId = await runTransaction(db, async tx => {
      const registration = (await tx.get(regRef)).data();
      if (!registration || registration.visitDate !== today) throw new VisitConflictError();
      if (registration.status === 'QUEUED' && registration.queueId && registration.serviceId === input.serviceId) {
        return registration.queueId as string;
      }
      if (registration.status !== 'VERIFIED' || registration.queueId) throw new VisitConflictError();

      const ticket = await issueNumber(tx, {
        registrationId: input.registrationId,
        patientId: registration.patientId,
        patientName: registration.patientName,
        serviceId: input.serviceId,
        serviceName: input.serviceName,
      }, today);
      tx.update(regRef, {
        status: 'QUEUED',
        queueId: ticket.queueId,
        staffId: input.staffId,
        complaints: input.complaints,
        complaintNote: input.complaintNote,
        serviceId: input.serviceId,
        serviceName: input.serviceName,
        updatedAt: serverTimestamp(),
      });
      return ticket.queueId;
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
          saveQueue(tx, previousRef, previous, { status: 'COMPLETED', completedAt: serverTimestamp() });
          if (previous.registrationId) {
            tx.update(doc(db, Collections.REGISTRATIONS, previous.registrationId), {
              status: 'COMPLETED', updatedAt: serverTimestamp(),
            });
          }
        }
      }
      saveQueue(tx, targetRef, target, {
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
        saveQueue(tx, queueRef, queue, { status: 'CALLED', calledAt: serverTimestamp(), callCount: (queue.callCount ?? 0) + 1 });
        tx.set(serviceRef, { currentServing: queue.queueNumber, currentServingQueueId: queueId }, { merge: true });
        return;
      }
      if (action === 'skip') {
        saveQueue(tx, queueRef, queue, {
          status: 'WAITING',
          queueOrder: Math.max(nextOrder ?? 0, (queue.queueOrder ?? queue.sequenceNumber) + 1),
          skipCount: (queue.skipCount ?? 0) + 1,
          lastSkippedAt: serverTimestamp(),
        });
      } else {
        saveQueue(tx, queueRef, queue, { status: 'COMPLETED', completedAt: serverTimestamp() });
        if (queue.registrationId) {
          tx.update(doc(db, Collections.REGISTRATIONS, queue.registrationId), {
            status: 'COMPLETED', updatedAt: serverTimestamp(),
          });
        }
      }
      tx.set(serviceRef, { currentServing: null, currentServingQueueId: null }, { merge: true });
    });
  }

  // Daftar publik sudah diurutkan berdasarkan queueOrder, lalu sequenceNumber.
  // Saat nomor yang dilewati dan nomor baru punya urutan sama, indeks tetap unik.
  getPosition(orderedQueues: QueueModel[], id: string): number | null {
    const index = orderedQueues.findIndex(queue => queue.id === id);
    return index < 0 ? null : index;
  }
}

export const queueService = new QueueService();
