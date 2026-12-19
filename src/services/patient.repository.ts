import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
  startAfter,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, Collections, fromFirestore } from '@/services/firebase';
import { PatientModel } from '@/types';

function buildMedicalRecordNumber(id: string, nik: string): string {
  // Dipakai untuk data baru. Data lama tetap kompatibel karena field ini optional.
  const source = (id || nik).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return `RM-${source.slice(-8)}`;
}

export class PatientRepository {
  async getById(id: string): Promise<PatientModel | null> {
    const docRef = doc(db, Collections.PATIENTS, id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    return { id: snap.id, ...fromFirestore(snap.data()) } as unknown as PatientModel;
  }

  async upsert(
    id: string,
    data: Omit<PatientModel, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<void> {
    const docRef = doc(db, Collections.PATIENTS, id);
    const existing = await getDoc(docRef);
    const medicalRecordNumber =
      data.medicalRecordNumber ||
      (existing.exists()
        ? (existing.data().medicalRecordNumber as string | undefined)
        : undefined) ||
      buildMedicalRecordNumber(id, data.nik);

    const payload = {
      ...data,
      medicalRecordNumber,
    };

    if (existing.exists()) {
      await updateDoc(docRef, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  async searchByNik(nik: string): Promise<PatientModel | null> {
    const q = query(
      collection(db, Collections.PATIENTS),
      where('nik', '==', nik),
      limit(1),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const docSnap = snap.docs[0];
    return { id: docSnap.id, ...fromFirestore(docSnap.data()) } as unknown as PatientModel;
  }

  async search(term: string): Promise<PatientModel[]> {
    const normalized = term.trim().toLowerCase();
    if (!normalized) return [];

    // Exact NIK lookup first (efficient common path).
    if (/^\d{16}$/.test(normalized)) {
      const exact = await this.searchByNik(normalized);
      return exact ? [exact] : [];
    }

    // Exact document ID lookup (useful when staff has a medical record/document ID).
    const byId = normalized.includes('/') ? null : await this.getById(term.trim());
    if (byId) return [byId];

    const patients = collection(db, Collections.PATIENTS);
    if (/^rm-[a-z0-9]{8}$/.test(normalized)) {
      const exact = await getDocs(query(patients, where('medicalRecordNumber', '==', normalized.toUpperCase()), limit(1)));
      if (!exact.empty) {
        const match = exact.docs[0];
        return [{ id: match.id, ...fromFirestore(match.data()) } as unknown as PatientModel];
      }
    }
    // Nama dan nomor parsial tetap dapat dicari pada data lama tanpa indeks teks.
    const results: PatientModel[] = [];
    const pageSize = 40;
    let cursor: QueryDocumentSnapshot | undefined;
    while (results.length < 30) {
      const page: QuerySnapshot = await getDocs(query(
        patients,
        ...(cursor ? [startAfter(cursor)] : []),
        limit(pageSize),
      ));
      for (const item of page.docs) {
        const raw = item.data();
        if ([raw.fullName, raw.medicalRecordNumber, raw.nik].some(
          field => typeof field === 'string' && field.toLowerCase().includes(normalized),
        )) {
          results.push({ id: item.id, ...fromFirestore(raw) } as unknown as PatientModel);
          if (results.length === 30) break;
        }
      }
      if (page.size < pageSize) break;
      cursor = page.docs[page.size - 1];
    }
    return results;
  }

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(db, Collections.PATIENTS, id));
  }
}

export const patientRepository = new PatientRepository();
