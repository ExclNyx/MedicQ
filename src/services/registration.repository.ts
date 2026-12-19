import {
  addDoc,
  collection,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db, Collections, fromFirestore, getTodayString } from '@/services/firebase';
import { RegistrationModel } from '@/types';

type ListenerErrorHandler = (error: Error) => void;

function reportListenerError(scope: string, onError?: ListenerErrorHandler) {
  return (error: Error) => {
    if (__DEV__) console.warn(`[MedicQ] Firestore listener ${scope} gagal:`);
    onError?.(error);
  };
}

function mapRegistration(id: string, raw: Record<string, unknown>): RegistrationModel {
  return { id, ...fromFirestore(raw) } as unknown as RegistrationModel;
}

function createdAtMs(registration: RegistrationModel): number {
  const value = registration.createdAt;
  return value instanceof Date ? value.getTime() : 0;
}

function newestFirst(items: RegistrationModel[]): RegistrationModel[] {
  return [...items].sort((a, b) => createdAtMs(b) - createdAtMs(a));
}

export class RegistrationRepository {
  async create(data: Omit<RegistrationModel, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const ref = await addDoc(collection(db, Collections.REGISTRATIONS), {
      ...data,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }

  listenPending(
    callback: (registrations: RegistrationModel[]) => void,
    onError?: ListenerErrorHandler,
  ): () => void {
    const today = getTodayString();
    const q = query(
      collection(db, Collections.REGISTRATIONS),
      where('visitDate', '==', today),
      where('status', '==', 'REGISTRATION_PENDING'),
    );
    return onSnapshot(q, (snap) => {
      const items = snap.docs
        .map((d) => mapRegistration(d.id, d.data() as Record<string, unknown>));
      callback(newestFirst(items).reverse());
    }, reportListenerError('registrations pending', onError));
  }

  listenVerified(
    callback: (registrations: RegistrationModel[]) => void,
    onError?: ListenerErrorHandler,
  ): () => void {
    const today = getTodayString();
    const q = query(
      collection(db, Collections.REGISTRATIONS),
      where('visitDate', '==', today),
      where('status', '==', 'VERIFIED'),
    );
    return onSnapshot(q, (snap) => {
      const items = snap.docs
        .map((d) => mapRegistration(d.id, d.data() as Record<string, unknown>));
      callback(newestFirst(items).reverse());
    }, reportListenerError('registrations verified', onError));
  }

  listenPatientToday(
    patientId: string,
    callback: (reg: RegistrationModel | null) => void,
    onError?: ListenerErrorHandler,
  ): () => void {
    const today = getTodayString();
    const q = query(
      collection(db, Collections.REGISTRATIONS),
      where('patientId', '==', patientId),
      where('visitDate', '==', today),
    );
    return onSnapshot(q, (snap) => {
      const todayItems = snap.docs
        .map((d) => mapRegistration(d.id, d.data() as Record<string, unknown>));
      callback(newestFirst(todayItems)[0] ?? null);
    }, reportListenerError('registration pasien hari ini', onError));
  }

  async getPatientHistory(patientId: string, limitCount = 20): Promise<RegistrationModel[]> {
    const q = query(
      collection(db, Collections.REGISTRATIONS),
      where('patientId', '==', patientId),
      orderBy('createdAt', 'desc'),
      limit(limitCount),
    );
    const snap = await getDocs(q);
    const items = snap.docs.map(
      (d) => mapRegistration(d.id, d.data() as Record<string, unknown>),
    );
    return items;
  }
}

export const registrationRepository = new RegistrationRepository();
