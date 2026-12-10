import { getTodayString } from "@/lib/date";
import { patientRepository } from "@/services/patient.repository";
import { registrationRepository } from "@/services/registration.repository";
import { RegistrationModel } from "@/types";

export interface CreateRegistrationInput {
  patientId: string;
  patientName: string;
  isManual?: boolean;
  /** Posisi pasien saat mendaftar (hasil expo-location). */
  checkin?: { latitude: number; longitude: number; accuracy: number | null; distance: number };
  /** Metadata surat rujukan yang sudah ter-upload ke Supabase Storage. */
  referral?: { path: string; name: string; mime: string; size: number };
}

export interface VerifyAndComplaintInput {
  registrationId: string;
  staffId: string;
  complaints: string[];
  complaintNote: string;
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
      checkinLatitude: input.checkin?.latitude ?? null,
      checkinLongitude: input.checkin?.longitude ?? null,
      checkinAccuracy: input.checkin?.accuracy ?? null,
      checkinDistance: input.checkin?.distance ?? null,
      referralPath: input.referral?.path ?? null,
      referralName: input.referral?.name ?? null,
      referralMime: input.referral?.mime ?? null,
      referralSize: input.referral?.size ?? null,
    });

    return id;
  }

  async verifyPatient(registrationId: string, staffId: string): Promise<void> {
    await registrationRepository.updateStatus(registrationId, "VERIFIED", {
      staffId,
    });
    const reg = await registrationRepository.getById(registrationId);
    if (reg) {
      await patientRepository.setVerified(reg.patientId, true);
    }
  }

  async updateComplaints(input: VerifyAndComplaintInput): Promise<void> {
    await registrationRepository.updateStatus(
      input.registrationId,
      "VERIFIED",
      {
        staffId: input.staffId,
        complaints: input.complaints,
        complaintNote: input.complaintNote,
      },
    );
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
