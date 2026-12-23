import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { Collections, db, getTodayString } from '@/services/firebase';
import { VisitConflictError } from '@/services/errorMessages';
import { registrationRepository } from "@/services/registration.repository";
import { RegistrationModel } from "@/types";

export class RegistrationService {
  async createRegistration(patientId: string): Promise<string> {
    const today = getTodayString();
    const { patientName, previousVisits } = await registrationRepository.getVisitContext(patientId, today);
    if (!patientName || previousVisits.some(visit => visit.status !== 'CANCELLED') || getTodayString() !== today) {
      throw new VisitConflictError();
    }

    // Dua perangkat yang mendaftar bersamaan menargetkan dokumen yang sama.
    // Aturan pasien menolak penimpaan. Kunjungan batal tetap ada di riwayat.
    const id = today + '_' + patientId + '_' + previousVisits.length;
    return registrationRepository.create(id, {
      patientId,
      patientName,
      visitDate: today,
      status: "REGISTRATION_PENDING",
      complaints: [],
      complaintNote: "",
      serviceId: null,
      serviceName: null,
      queueId: null,
      staffId: null,
      isManual: false,
    });
  }

  async verifyPatient(registrationId: string, staffId: string, patientId: string): Promise<void> {
    const ref = doc(db, Collections.REGISTRATIONS, registrationId);
    await runTransaction(db, async tx => {
      const visit = (await tx.get(ref)).data();
      if (!visit || visit.patientId !== patientId || visit.visitDate !== getTodayString() || visit.queueId ||
          !['REGISTRATION_PENDING', 'VERIFIED'].includes(visit.status)) {
        throw new VisitConflictError();
      }
      if (visit.status === 'VERIFIED') return;
      tx.update(doc(db, Collections.PATIENTS, visit.patientId), {
        isVerified: true,
        updatedAt: serverTimestamp(),
      });
      tx.update(ref, { status: 'VERIFIED', staffId, updatedAt: serverTimestamp() });
    });
  }

  async getHistory(patientId: string): Promise<RegistrationModel[]> {
    return registrationRepository.getPatientHistory(patientId);
  }
}

export const registrationService = new RegistrationService();
