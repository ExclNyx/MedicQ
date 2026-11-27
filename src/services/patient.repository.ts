import { supabase } from '@/lib/supabase';
import { toDate } from '@/lib/date';
import type { PatientModel } from '@/types';

type PatientRow = Record<string, any> & { id: string };

function mapPatient(row: PatientRow): PatientModel {
  return {
    id: row.id,
    nik: row.nik ?? '',
    fullName: row.fullName ?? '',
    dateOfBirth: toDate(row.dateOfBirth),
    gender: row.gender,
    address: row.address ?? '',
    phoneNumber: row.phoneNumber ?? '',
    isVerified: Boolean(row.isVerified),
    medicalRecordNumber: row.medicalRecordNumber ?? undefined,
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt),
  };
}

function buildMedicalRecordNumber(id: string, nik: string): string {
  const source = (id || nik).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return `RM-${source.slice(-8)}`;
}

export class PatientRepository {
  async getById(id: string): Promise<PatientModel | null> {
    const { data, error } = await supabase.from('patients').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? mapPatient(data as PatientRow) : null;
  }

  async upsert(
    id: string,
    data: Omit<PatientModel, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<void> {
    const existing = await this.getById(id);
    const payload = {
      id,
      nik: data.nik,
      fullName: data.fullName.trim(),
      dateOfBirth: data.dateOfBirth.toISOString().slice(0, 10),
      gender: data.gender,
      address: data.address.trim(),
      phoneNumber: data.phoneNumber,
      isVerified: data.isVerified,
      medicalRecordNumber: data.medicalRecordNumber || existing?.medicalRecordNumber || buildMedicalRecordNumber(id, data.nik),
      updatedAt: new Date().toISOString(),
      ...(!existing ? { createdAt: new Date().toISOString() } : {}),
    };
    const { error } = await supabase.from('patients').upsert(payload, { onConflict: 'id' });
    if (error) throw error;
  }

  async setVerified(id: string, isVerified: boolean): Promise<void> {
    const { error } = await supabase.from('patients').update({ isVerified, updatedAt: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  }

  async searchByNik(nik: string): Promise<PatientModel | null> {
    const { data, error } = await supabase.from('patients').select('*').eq('nik', nik.trim()).maybeSingle();
    if (error) throw error;
    return data ? mapPatient(data as PatientRow) : null;
  }

  async search(term: string): Promise<PatientModel[]> {
    const normalized = term.trim();
    if (!normalized) return [];
    if (/^\d{16}$/.test(normalized)) {
      const exact = await this.searchByNik(normalized);
      return exact ? [exact] : [];
    }
    const byId = await this.getById(normalized);
    if (byId) return [byId];
    const { data, error } = await supabase.from('patients').select('*').or(
      `fullName.ilike.%${normalized.replace(/[%_,]/g, '')}%,medicalRecordNumber.ilike.%${normalized.replace(/[%_,]/g, '')}%,nik.ilike.%${normalized.replace(/[%_,]/g, '')}%`,
    ).limit(50);
    if (error) throw error;
    return (data ?? []).map((row) => mapPatient(row as PatientRow));
  }

  async listAll(): Promise<PatientModel[]> {
    const { data, error } = await supabase.from('patients').select('*').order('createdAt', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row) => mapPatient(row as PatientRow));
  }

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('patients').delete().eq('id', id);
    if (error) throw error;
  }
}

export const patientRepository = new PatientRepository();
