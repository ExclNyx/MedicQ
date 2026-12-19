import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { db, Collections, fromFirestore, getTodayString } from '@/services/firebase';
import { QueueModel } from '@/types';

function getQueueOrder(queue: QueueModel): number {
  return typeof queue.queueOrder === 'number' && Number.isFinite(queue.queueOrder)
    ? queue.queueOrder
    : queue.sequenceNumber;
}

function sortWaitingOrder(items: QueueModel[]): QueueModel[] {
  return [...items].sort((a, b) => {
    const orderDiff = getQueueOrder(a) - getQueueOrder(b);
    if (orderDiff !== 0) return orderDiff;
    return a.sequenceNumber - b.sequenceNumber;
  });
}

type ListenerErrorHandler = (error: Error) => void;

function reportListenerError(scope: string, onError?: ListenerErrorHandler) {
  return (error: Error) => {
    if (__DEV__) console.warn(`[MedicQ] Firestore listener ${scope} gagal:`);
    onError?.(error);
  };
}

export class QueueRepository {
  async getById(id: string): Promise<QueueModel | null> {
    const docRef = doc(db, Collections.QUEUES, id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    return { id: snap.id, ...fromFirestore(snap.data()) } as unknown as QueueModel;
  }

  /**
   * Mendapatkan seluruh antrean aktif hari ini lalu mengurutkannya di client.
   * Urutan memakai queueOrder (untuk antrean yang pernah no-show) dan fallback
   * ke sequenceNumber agar data lama tetap kompatibel.
   */
  async listActiveByServiceToday(serviceId: string): Promise<QueueModel[]> {
    const today = getTodayString();
    const q = query(
      collection(db, Collections.QUEUES),
      where('serviceId', '==', serviceId),
      where('visitDate', '==', today),
    );

    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...fromFirestore(d.data()) } as unknown as QueueModel))
      .filter((queue) => (queue.status === 'WAITING' || queue.status === 'CALLED' || queue.status === 'SERVING'));
    return sortWaitingOrder(items);
  }

  listenByService(
    serviceId: string,
    callback: (queues: QueueModel[]) => void,
    onError?: ListenerErrorHandler,
  ): () => void {
    const today = getTodayString();
    const q = query(
      collection(db, Collections.QUEUES),
      where('serviceId', '==', serviceId),
      where('visitDate', '==', today),
    );

    return onSnapshot(q, (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...fromFirestore(d.data()) } as unknown as QueueModel))
        .filter((queue) => (queue.status === 'WAITING' || queue.status === 'CALLED' || queue.status === 'SERVING'));
      callback(sortWaitingOrder(items));
    }, reportListenerError('antrean poli', onError));
  }

  /**
   * Antrean poli versi AMAN (tanpa nama/ID pasien) untuk layar pasien.
   * Disalin oleh server (Cloud Function mirrorPublicQueue).
   */
  listenPublicByService(
    serviceId: string,
    callback: (queues: QueueModel[]) => void,
    onError?: ListenerErrorHandler,
  ): () => void {
    const today = getTodayString();
    const q = query(
      collection(db, Collections.PUBLIC_QUEUES),
      where('serviceId', '==', serviceId),
      where('visitDate', '==', today),
    );

    return onSnapshot(q, (snap) => {
      const items = snap.docs
        .map((d) => ({
          patientId: '',
          patientName: '',
          registrationId: '',
          ...fromFirestore(d.data()),
          id: d.id,
        } as unknown as QueueModel))
        .filter((queue) => (queue.status === 'WAITING' || queue.status === 'CALLED' || queue.status === 'SERVING'));
      callback(sortWaitingOrder(items));
    }, reportListenerError('antrean publik', onError));
  }

  listenById(
    id: string,
    callback: (queue: QueueModel | null) => void,
    onError?: ListenerErrorHandler,
  ): () => void {
    const docRef = doc(db, Collections.QUEUES, id);
    return onSnapshot(docRef, (docSnap) => {
      if (!docSnap.exists()) {
        callback(null);
        return;
      }
      callback({ id: docSnap.id, ...fromFirestore(docSnap.data()) } as unknown as QueueModel);
    }, reportListenerError('detail antrean', onError));
  }

  async getNextWaiting(serviceId: string): Promise<QueueModel | null> {
    const active = await this.listActiveByServiceToday(serviceId);
    return active.find((queue) => queue.status === 'WAITING') ?? null;
  }

  listenAllByServiceToday(
    serviceId: string,
    callback: (queues: QueueModel[]) => void,
    onError?: ListenerErrorHandler,
  ): () => void {
    const today = getTodayString();
    const q = query(
      collection(db, Collections.QUEUES),
      where('serviceId', '==', serviceId),
      where('visitDate', '==', today),
    );

    return onSnapshot(q, (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...fromFirestore(d.data()) } as unknown as QueueModel));
      callback(sortWaitingOrder(items));
    }, reportListenerError('semua antrean poli', onError));
  }
}

export const queueRepository = new QueueRepository();
