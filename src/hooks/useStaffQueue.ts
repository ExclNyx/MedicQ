import { useEffect } from "react";
import { Alert } from "react-native";
import { useQueueStore } from "@/hooks/useQueueStore";
import { queueRepository } from "@/services/queue.repository";
import { registrationRepository } from "@/services/registration.repository";
import type { ServiceModel } from "@/types";

function friendlyListenerError(error: Error): string {
  const code = (error as Error & { code?: string }).code ?? "";
  if (code === "42501" || /permission|row-level security|rls/i.test(error.message)) {
    return "Akses database ditolak. Pastikan akun memiliki role petugas/admin dan kebijakan RLS Supabase sudah benar.";
  }
  if (/network|fetch/i.test(error.message)) return "Koneksi ke Supabase terputus. Periksa internet.";
  if (/timeout|timed out/i.test(error.message)) return "Waktu permintaan ke Supabase habis.";
  return error.message || "Tidak dapat memuat data. Periksa koneksi dan konfigurasi Supabase.";
}

function showListenerError(scope: string, error: Error) {
  console.warn(`[MedicQ] ${scope}:`, error);
  Alert.alert(`${scope} gagal dimuat`, friendlyListenerError(error));
}

export const useStaffQueue = (selectedServiceId: string) => {
  const {
    staffServiceQueues, pendingRegistrations, verifiedRegistrations, services,
    setStaffServiceQueues, setPendingRegistrations, setVerifiedRegistrations, setServices,
  } = useQueueStore();

  useEffect(() => {
    const pendingUnsub = registrationRepository.listenPending(
      setPendingRegistrations,
      (error) => { setPendingRegistrations([]); showListenerError("Pendaftaran pending", error); },
    );
    const verifiedUnsub = registrationRepository.listenVerified(
      setVerifiedRegistrations,
      (error) => { setVerifiedRegistrations([]); showListenerError("Pendaftaran terverifikasi", error); },
    );
    const servicesUnsub = queueRepository.listenServices(
      (items: ServiceModel[]) => setServices(items),
      (error) => { setServices([]); showListenerError("Daftar poli", error); },
    );
    return () => { pendingUnsub(); verifiedUnsub(); servicesUnsub(); };
  }, [setPendingRegistrations, setVerifiedRegistrations, setServices]);

  useEffect(() => {
    if (!selectedServiceId) { setStaffServiceQueues([]); return; }
    const unsubscribe = queueRepository.listenAllByServiceToday(
      selectedServiceId,
      setStaffServiceQueues,
      (error) => { setStaffServiceQueues([]); showListenerError("Antrean poli", error); },
    );
    return unsubscribe;
  }, [selectedServiceId, setStaffServiceQueues]);

  const currentServing = staffServiceQueues.find((queue) => queue.status === "CALLED" || queue.status === "SERVING");
  const waitingQueues = staffServiceQueues.filter((queue) => queue.status === "WAITING");
  const completedQueues = staffServiceQueues.filter((queue) => queue.status === "COMPLETED" || queue.status === "SKIPPED");
  return { staffServiceQueues, pendingRegistrations, verifiedRegistrations, services, currentServing, waitingQueues, completedQueues };
};
