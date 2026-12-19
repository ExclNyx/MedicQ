import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { Collections, db, getTodayString } from '@/services/firebase';
import { VisitConflictError } from '@/services/errorMessages';
import { registrationRepository } from "@/services/registration.repository";
import { RegistrationModel } from "@/types";

export interface CreateRegistrationInput {
  patientId: string;
  patientName: string;
  isManual?: boolean;
}

export class RegistrationService {
  async createRegistration(input: CreateRegistrationInput): Promise<string> {
    const today = getTodayString();

    // Check if patient already has a registration today
    const existing = await this.getPatientTodayRegistration(input.patientId);
    if (existing && existing.status !== "CANCELLED") {
      throw new Error("Pasien sudah terdaftar hari ini");
    }

    const id = await registrationRepository.create({
      patientId: input.patientId,
      patientName: input.patientName,
      visitDate: today,
      status: "REGISTRATION_PENDING",
      complaints: [],
      complaintNote: "",
      serviceId: null,
      serviceName: null,
      queueId: null,
      staffId: null,
      isManual: input.isManual ?? false,
    });

    return id;
  }

  async verifyPatient(registrationId: string, staffId: string): Promise<void> {
    const ref = doc(db, Collections.REGISTRATIONS, registrationId);
    await runTransaction(db, async tx => {
      const visit = (await tx.get(ref)).data();
      if (!visit || visit.visitDate !== getTodayString() || visit.queueId ||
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

  async getPatientTodayRegistration(
    patientId: string,
  ): Promise<RegistrationModel | null> {
    return new Promise((resolve, reject) => {
      const unsub = registrationRepository.listenPatientToday(
        patientId,
        (reg) => {
          unsub();
          resolve(reg);
        },
        (error) => {
          unsub();
          reject(error);
        },
      );
    });
  }

  async getHistory(patientId: string): Promise<RegistrationModel[]> {
    return registrationRepository.getPatientHistory(patientId);
  }
}

export const registrationService = new RegistrationService();
