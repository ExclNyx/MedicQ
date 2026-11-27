import { supabase } from '@/lib/supabase';
import { getTodayString, toDate, toNullableDate } from '@/lib/date';
import type { QueueModel, QueueStatus, ServiceModel } from '@/types';

type QueueRow = Record<string, any> & { id: string };
type ListenerErrorHandler = (error: Error) => void;

function mapQueue(row: QueueRow): QueueModel {
  return {
    id: row.id,
    queueNumber: row.queueNumber ?? '',
    patientId: row.patientId ?? '',
    patientName: row.patientName ?? '',
    serviceId: row.serviceId ?? '',
    serviceName: row.serviceName ?? '',
    registrationId: row.registrationId ?? '',
    visitDate: row.visitDate,
    status: row.status,
    sequenceNumber: Number(row.sequenceNumber ?? 0),
    queueOrder: Number(row.queueOrder ?? row.sequenceNumber ?? 0),
    skipCount: Number(row.skipCount ?? 0),
    callCount: Number(row.callCount ?? 0),
    createdAt: toDate(row.createdAt),
    calledAt: toNullableDate(row.calledAt),
    servedAt: toNullableDate(row.servedAt),
    completedAt: toNullableDate(row.completedAt),
    lastSkippedAt: toNullableDate(row.lastSkippedAt),
  };
}

function mapService(row: Record<string, any>): ServiceModel {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    isActive: Boolean(row.isActive),
    currentServing: row.currentServing ?? null,
    currentServingQueueId: row.currentServingQueueId ?? null,
  };
}

function sortWaitingOrder(items: QueueModel[]): QueueModel[] {
  return [...items].sort((a, b) => (a.queueOrder ?? a.sequenceNumber) - (b.queueOrder ?? b.sequenceNumber) || a.sequenceNumber - b.sequenceNumber);
}

function reportListenerError(scope: string, onError?: ListenerErrorHandler) {
  return (error: Error) => {
    console.warn(`[MedicQ] Supabase ${scope} gagal:`, error.message);
    onError?.(error);
  };
}

export class QueueRepository {
  async create(data: Omit<QueueModel, 'id' | 'createdAt'>): Promise<string> {
    const { data: row, error } = await supabase.from('queues').insert(data).select('id').single();
    if (error) throw error;
    return row.id;
  }

  async getById(id: string): Promise<QueueModel | null> {
    const { data, error } = await supabase.from('queues').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? mapQueue(data as QueueRow) : null;
  }

  async updateStatus(id: string, status: QueueStatus, extra?: Record<string, unknown>): Promise<void> {
    const now = new Date().toISOString();
    const updates: Record<string, unknown> = { ...extra, status };
    if (status === 'CALLED') updates.calledAt = now;
    if (status === 'SERVING') updates.servedAt = now;
    if (status === 'COMPLETED') updates.completedAt = now;
    if (status === 'WAITING') updates.lastSkippedAt ??= now;
    const { error } = await supabase.from('queues').update(updates).eq('id', id);
    if (error) throw error;
  }

  async getNextNumber(serviceId: string, date: string): Promise<number> {
    const { data, error } = await supabase.rpc('get_next_queue_number', { p_service_id: serviceId, p_date: date });
    if (error) throw error;
    return Number(data);
  }

  async listActiveByServiceToday(serviceId: string): Promise<QueueModel[]> {
    const { data, error } = await supabase.from('queues').select('*').eq('serviceId', serviceId).eq('visitDate', getTodayString())
      .in('status', ['WAITING', 'CALLED', 'SERVING']);
    if (error) throw error;
    return sortWaitingOrder((data ?? []).map((row) => mapQueue(row as QueueRow)));
  }

  listenByService(serviceId: string, callback: (queues: QueueModel[]) => void, onError?: ListenerErrorHandler): () => void {
    let active = true;
    const load = async () => {
      const { data, error } = await supabase.from('queue_public').select('*').eq('serviceId', serviceId).eq('visitDate', getTodayString())
        .in('status', ['WAITING', 'CALLED', 'SERVING']);
      if (error) throw error;
      if (active) callback(sortWaitingOrder((data ?? []).map((row) => mapQueue(row as QueueRow))));
    };
    const channel = supabase.channel(`medicq-public-queue-${serviceId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queue_public', filter: `serviceId=eq.${serviceId}` }, () => {
        void load().catch((error) => reportListenerError('antrean publik', onError)(error as Error));
      })
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reportListenerError('antrean publik', onError)(error instanceof Error ? error : new Error('Realtime tidak tersedia.'));
      });
    void load().catch((error) => reportListenerError('antrean publik', onError)(error as Error));
    return () => { active = false; void supabase.removeChannel(channel); };
  }

  listenById(id: string, callback: (queue: QueueModel | null) => void, onError?: ListenerErrorHandler): () => void {
    let active = true;
    const load = async () => {
      const { data, error } = await supabase.from('queues').select('*').eq('id', id).maybeSingle();
      if (error) throw error;
      if (active) callback(data ? mapQueue(data as QueueRow) : null);
    };
    const channel = supabase.channel(`medicq-queue-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queues', filter: `id=eq.${id}` }, () => {
        void load().catch((error) => reportListenerError('detail antrean', onError)(error as Error));
      })
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reportListenerError('detail antrean', onError)(error instanceof Error ? error : new Error('Realtime tidak tersedia.'));
      });
    void load().catch((error) => reportListenerError('detail antrean', onError)(error as Error));
    return () => { active = false; void supabase.removeChannel(channel); };
  }

  async getNextWaiting(serviceId: string): Promise<QueueModel | null> {
    const active = await this.listActiveByServiceToday(serviceId);
    return active.find((queue) => queue.status === 'WAITING') ?? null;
  }

  listenAllByServiceToday(serviceId: string, callback: (queues: QueueModel[]) => void, onError?: ListenerErrorHandler): () => void {
    let active = true;
    const load = async () => {
      const { data, error } = await supabase.from('queues').select('*').eq('serviceId', serviceId).eq('visitDate', getTodayString());
      if (error) throw error;
      if (active) callback(sortWaitingOrder((data ?? []).map((row) => mapQueue(row as QueueRow))));
    };
    const channel = supabase.channel(`medicq-staff-queues-${serviceId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'queues', filter: `serviceId=eq.${serviceId}` }, () => {
        void load().catch((error) => reportListenerError('antrean petugas', onError)(error as Error));
      })
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reportListenerError('antrean petugas', onError)(error instanceof Error ? error : new Error('Realtime tidak tersedia.'));
      });
    void load().catch((error) => reportListenerError('antrean petugas', onError)(error as Error));
    return () => { active = false; void supabase.removeChannel(channel); };
  }

  listenServices(callback: (services: ServiceModel[]) => void, onError?: ListenerErrorHandler): () => void {
    let active = true;
    const load = async () => {
      const { data, error } = await supabase.from('services').select('*').eq('isActive', true).order('name');
      if (error) throw error;
      if (active) callback((data ?? []).map(mapService));
    };
    const channel = supabase.channel('medicq-services')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'services' }, () => {
        void load().catch((error) => reportListenerError('daftar poli', onError)(error as Error));
      })
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reportListenerError('daftar poli', onError)(error instanceof Error ? error : new Error('Realtime tidak tersedia.'));
      });
    void load().catch((error) => reportListenerError('daftar poli', onError)(error as Error));
    return () => { active = false; void supabase.removeChannel(channel); };
  }

  async updateServiceServing(serviceId: string, queueNumber: string | null, queueId: string | null): Promise<void> {
    const { error } = await supabase.from('services').update({ currentServing: queueNumber, currentServingQueueId: queueId }).eq('id', serviceId);
    if (error) throw error;
  }

  async listAllByServiceToday(serviceId: string): Promise<QueueModel[]> {
    const { data, error } = await supabase.from('queues').select('*').eq('serviceId', serviceId).eq('visitDate', getTodayString());
    if (error) throw error;
    return sortWaitingOrder((data ?? []).map((row) => mapQueue(row as QueueRow)));
  }
}

export const queueRepository = new QueueRepository();
