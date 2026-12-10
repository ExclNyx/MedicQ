import { supabase } from '@/lib/supabase';
import { getTodayString, toDate } from '@/lib/date';
import type { RegistrationModel, RegistrationStatus } from '@/types';

type RegistrationRow = Record<string, any> & { id: string };
type ListenerErrorHandler = (error: Error) => void;

function mapRegistration(row: RegistrationRow): RegistrationModel {
  return {
    id: row.id,
    patientId: row.patientId ?? '',
    patientName: row.patientName ?? '',
    visitDate: row.visitDate,
    status: row.status,
    complaints: row.complaints ?? [],
    complaintNote: row.complaintNote ?? '',
    serviceId: row.serviceId ?? null,
    serviceName: row.serviceName ?? null,
    queueId: row.queueId ?? null,
    staffId: row.staffId ?? null,
    isManual: Boolean(row.isManual),
    checkinLatitude: row.checkinLatitude ?? null,
    checkinLongitude: row.checkinLongitude ?? null,
    checkinAccuracy: row.checkinAccuracy ?? null,
    checkinDistance: row.checkinDistance ?? null,
    referralPath: row.referralPath ?? null,
    referralName: row.referralName ?? null,
    referralMime: row.referralMime ?? null,
    referralSize: row.referralSize ?? null,
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt),
  };
}

function reportListenerError(scope: string, onError?: ListenerErrorHandler) {
  return (error: Error) => {
    console.warn(`[MedicQ] Supabase Realtime ${scope} gagal:`, error.message);
    onError?.(error);
  };
}

function newestFirst(items: RegistrationModel[]): RegistrationModel[] {
  return [...items].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export class RegistrationRepository {
  async create(data: Omit<RegistrationModel, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const now = new Date().toISOString();
    const { data: row, error } = await supabase.from('registrations').insert({
      ...data,
      createdAt: now,
      updatedAt: now,
    }).select('id').single();
    if (error) throw error;
    return row.id;
  }

  async getById(id: string): Promise<RegistrationModel | null> {
    const { data, error } = await supabase.from('registrations').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? mapRegistration(data as RegistrationRow) : null;
  }

  async updateStatus(id: string, status: RegistrationStatus, extra?: Partial<RegistrationModel>): Promise<void> {
    const payload: Record<string, unknown> = { ...extra, status, updatedAt: new Date().toISOString() };
    delete payload.id;
    delete payload.createdAt;
    const { error } = await supabase.from('registrations').update(payload).eq('id', id);
    if (error) throw error;
  }

  private listenToday(
    callback: (rows: RegistrationModel[]) => void,
    onError?: ListenerErrorHandler,
    patientId?: string,
  ): () => void {
    let active = true;
    const load = async () => {
      let query = supabase.from('registrations').select('*').eq('visitDate', getTodayString());
      if (patientId) query = query.eq('patientId', patientId);
      const { data, error } = await query;
      if (error) throw error;
      if (active) callback(newestFirst((data ?? []).map((row) => mapRegistration(row as RegistrationRow))));
    };
    const channel = supabase.channel(`medicq-registrations-${patientId ?? 'staff'}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registrations' }, () => {
        void load().catch((error) => reportListenerError('registrations', onError)(error as Error));
      })
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reportListenerError('registrations', onError)(error instanceof Error ? error : new Error('Realtime tidak tersedia.'));
      });
    void load().catch((error) => reportListenerError('registrations', onError)(error as Error));
    return () => { active = false; void supabase.removeChannel(channel); };
  }

  listenPending(callback: (rows: RegistrationModel[]) => void, onError?: ListenerErrorHandler): () => void {
    return this.listenToday((rows) => callback(rows.filter((item) => item.status === 'REGISTRATION_PENDING').reverse()), onError);
  }

  listenVerified(callback: (rows: RegistrationModel[]) => void, onError?: ListenerErrorHandler): () => void {
    return this.listenToday((rows) => callback(rows.filter((item) => item.status === 'VERIFIED').reverse()), onError);
  }

  listenPatientToday(patientId: string, callback: (registration: RegistrationModel | null) => void, onError?: ListenerErrorHandler): () => void {
    return this.listenToday((rows) => callback(rows[0] ?? null), onError, patientId);
  }

  async getPatientHistory(patientId: string, limitCount = 20): Promise<RegistrationModel[]> {
    const { data, error } = await supabase.from('registrations').select('*').eq('patientId', patientId)
      .order('createdAt', { ascending: false }).limit(limitCount);
    if (error) throw error;
    return (data ?? []).map((row) => mapRegistration(row as RegistrationRow));
  }
}

export const registrationRepository = new RegistrationRepository();
