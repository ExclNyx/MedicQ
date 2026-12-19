import { create } from 'zustand';

interface QueueState {
  selectedServiceId: string;
  lastNotifiedEvent: string | null;
  setSelectedServiceId: (id: string) => void;
  setLastNotifiedEvent: (event: string | null) => void;
}

// Data pasien dan petugas berada di layar masing-masing, hanya preferensi yang dibagi.
export const useQueueStore = create<QueueState>((set) => ({
  selectedServiceId: 'poli_umum',
  lastNotifiedEvent: null,
  setSelectedServiceId: (selectedServiceId) => set({ selectedServiceId }),
  setLastNotifiedEvent: (lastNotifiedEvent) => set({ lastNotifiedEvent }),
}));
