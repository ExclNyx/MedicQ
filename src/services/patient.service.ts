import { Gender, PatientModel } from '@/types';
import { patientRepository } from '@/services/patient.repository';
import { userRepository } from '@/services/user.repository';
import { auth } from '@/services/firebase';
import { updateProfile as updateAuthProfile } from 'firebase/auth';

export interface CreatePatientInput {
  nik: string;
  fullName: string;
  dateOfBirth: Date;
  gender: Gender;
  address: string;
  phoneNumber: string;
  medicalRecordNumber?: string;
}

export class PatientService {
  async createOrUpdateProfile(patientId: string, input: CreatePatientInput): Promise<void> {
    await patientRepository.upsert(patientId, {
      ...input,
      isVerified: false,
    });
  }

  /**
   * Ubah data yang aman diubah pasien sendiri (nama, alamat, no HP).
   * NIK, tanggal lahir, dan jenis kelamin tidak diubah, dan status
   * verifikasi tetap dipertahankan (createOrUpdateProfile akan meresetnya).
   */
  async updateContactProfile(
    patientId: string,
    input: { fullName: string; address: string; phoneNumber: string },
  ): Promise<void> {
    const existing = await patientRepository.getById(patientId);
    if (!existing) throw new Error('Data diri belum dilengkapi.');

    await patientRepository.upsert(patientId, {
      nik: existing.nik,
      fullName: input.fullName.trim(),
      dateOfBirth: existing.dateOfBirth,
      gender: existing.gender,
      address: input.address.trim(),
      phoneNumber: input.phoneNumber.replace(/[\s-]/g, ''),
      isVerified: existing.isVerified,
      medicalRecordNumber: existing.medicalRecordNumber,
    });

    // Nama tampilan (sapaan di beranda) ikut diperbarui.
    await userRepository.updateDisplayName(patientId, input.fullName.trim());
    if (auth.currentUser) {
      await updateAuthProfile(auth.currentUser, { displayName: input.fullName.trim() });
    }
  }

  async getProfile(patientId: string): Promise<PatientModel | null> {
    return patientRepository.getById(patientId);
  }

  async findByNik(nik: string): Promise<PatientModel | null> {
    return patientRepository.searchByNik(nik);
  }

  async search(term: string): Promise<PatientModel[]> {
    return patientRepository.search(term);
  }

  async listAll(): Promise<PatientModel[]> {
    return patientRepository.listAll();
  }

  async delete(patientId: string): Promise<void> {
    return patientRepository.delete(patientId);
  }

  maskNik(nik: string): string {
    if (!nik || nik.length < 4) return '****';
    return '*'.repeat(nik.length - 4) + nik.slice(-4);
  }
}

export const patientService = new PatientService();
