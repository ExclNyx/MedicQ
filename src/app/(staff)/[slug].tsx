import { getFirebaseErrorMessage } from '@/services/errorMessages';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { OutlineButton } from '@/components/ui/OutlineButton';
import { RegistrationItem } from '@/components/staff/RegistrationItem';
import { QueueListItem } from '@/components/staff/QueueListItem';
import { StaffHeader } from '@/components/ui/StaffHeader';
import { DEFAULT_SERVICES } from '@/constants/poli-options';
import type { PatientModel, QueueModel, RegistrationModel } from '@/types';
import { useColors } from '@/hooks/useMedicQTheme';
import { useAuthStore } from '@/hooks/useAuthStore';
import { useQueueStore } from '@/hooks/useQueueStore';
import { useStaffQueue } from '@/hooks/useStaffQueue';
import { patientService } from '@/services/patient.service';

const TITLES = new Map([
  ['cari-pasien', 'Cari pasien'],
  ['verifikasi-pasien', 'Verifikasi pasien'],
  ['keluhan', 'Keluhan dan poli'],
  ['antrian', 'Daftar antrean'],
  ['riwayat', 'Riwayat pelayanan'],
]);

function SearchResultCard({ patient }: { patient: PatientModel }) {
  const c = useColors();
  return (
    <View style={[styles.resultCard, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
      <View style={[styles.resultIcon, { backgroundColor: c.primaryContainer }]}>
        <Ionicons name="person-outline" size={22} color={c.primary} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.resultName, { color: c.onSurface }]}>{patient.fullName}</Text>
        <Text style={[styles.resultMeta, { color: c.onSurfaceVariant }]}>NIK: {patientService.maskNik(patient.nik)}</Text>
        <Text style={[styles.resultMeta, { color: c.onSurfaceVariant }]}>RM: {patient.medicalRecordNumber ?? `RM-${patient.id.slice(-8).toUpperCase()}`}</Text>
        <Text style={[styles.resultStatus, { color: patient.isVerified ? c.success : c.warning }]}>
          {patient.isVerified ? 'Terverifikasi' : 'Belum diverifikasi'}
        </Text>
      </View>
      <TouchableOpacity
        onPress={() => router.push(`/(staff)/patient-detail?id=${patient.id}`)}
        style={[styles.detailButton, { borderColor: c.primary }]}
      >
        <Text style={[styles.detailButtonText, { color: c.primary }]}>Buka</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function StaffModuleScreen() {
  const c = useColors();
  const params = useLocalSearchParams<{ slug?: string }>();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const title = TITLES.get(slug);
  const user = useAuthStore((state) => state.user);
  const selectedServiceId = useQueueStore(state => state.selectedServiceId);
  const setSelectedServiceId = useQueueStore(state => state.setSelectedServiceId);
  const serviceId = selectedServiceId || DEFAULT_SERVICES[0].id;
  const { pendingRegistrations, verifiedRegistrations, currentServing, waitingQueues, completedQueues: completedOrSkipped,
    error, loading, retry } = useStaffQueue(serviceId, slug);
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [results, setResults] = useState<PatientModel[]>([]);
  const activeService = DEFAULT_SERVICES.find((s) => s.id === serviceId) ?? DEFAULT_SERVICES[0];

  const doSearch = async () => {
    const term = search.trim();
    if (!term) {
      setResults([]);
      return;
    }
    if (searching) return;
    setSearchError(null);
    setSearching(true);
    try {
      setResults(await patientService.search(term));
      setSearched(true);
    } catch (e) {
      setSearchError(getFirebaseErrorMessage(e));
    } finally {
      setSearching(false);
    }
  };



  const openRegistration = (regId: string, patientId: string) =>
    router.push(`/(staff)/patient-detail?id=${patientId}&regId=${regId}`);

  const openComplaint = (regId: string) =>
    router.push(`/(staff)/complaint-form?regId=${regId}`);

  if (!title) return <Redirect href="/(staff)/dashboard" />;

  const renderBody = () => {


    if (error) {
      return (
        <View style={styles.stack}>
          <Text accessibilityRole="alert" style={{ color: c.error }}>{error}</Text>
          <OutlineButton label="Coba lagi" onPress={retry} icon="refresh-outline" />
        </View>
      );
    }
    if (loading) return <ActivityIndicator color={c.primary} />;

    if (slug === 'cari-pasien') {
      return (
        <View style={styles.stack}>
          <View style={[styles.searchCard, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
            <Text style={[styles.cardTitle, { color: c.onSurface }]}>Cari Pasien</Text>
            <Text style={[styles.cardDescription, { color: c.onSurfaceVariant }]}>NIK, nama, atau nomor rekam medis.</Text>
            <View style={[styles.searchBox, { borderColor: c.outlineVariant, backgroundColor: c.surfaceSoft }]}>
              <Ionicons name="search-outline" size={20} color={c.outline} />
              <TextInput
                value={search}
                editable={!searching}
                onChangeText={value => {
                  setSearch(value);
                  setResults([]);
                  setSearched(false);
                  setSearchError(null);
                }}
                onSubmitEditing={doSearch}
                placeholder="Masukkan NIK, nama, atau nomor RM"
                placeholderTextColor={c.outline}
                style={[styles.searchInput, { color: c.onSurface }]}
                returnKeyType="search"
              />
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cari pasien" hitSlop={10} onPress={doSearch} disabled={searching || !search.trim()}>
                {searching ? <ActivityIndicator color={c.primary} /> : <Ionicons name="arrow-forward-circle" size={24} color={c.primary} />}
              </TouchableOpacity>
            </View>
          </View>
          {searchError && <Text accessibilityRole="alert" style={{ color: c.error }}>{searchError}</Text>}
          {results.length === 30 && <Text style={{ color: c.onSurfaceVariant }}>Menampilkan 30 hasil pertama. Perjelas kata pencarian untuk mempersempit hasil.</Text>}
          {!searching && searched && !searchError && results.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
              <Ionicons name="search-outline" size={30} color={c.outline} />
              <Text style={[styles.emptyTitle, { color: c.onSurface }]}>Pasien tidak ditemukan</Text>
              <Text style={[styles.emptyText, { color: c.onSurfaceVariant }]}>Coba periksa NIK, nama, atau nomor rekam medis.</Text>
            </View>
          ) : null}
        </View>
      );
    }

    if (slug === 'verifikasi-pasien') {
      const list = pendingRegistrations;
      return (
        <View style={styles.stack}>
          <View style={[styles.summaryCard, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
            <Text style={[styles.bigNumber, { color: c.primary }]}>{list.length}</Text>
            <Text style={[styles.cardTitle, { color: c.onSurface }]}>Menunggu Verifikasi</Text>
            <Text style={[styles.cardDescription, { color: c.onSurfaceVariant }]}>Pilih pasien untuk memeriksa identitasnya.</Text>
          </View>
          {list.length === 0 ? <Empty label="Tidak ada pendaftaran yang menunggu." /> : null}
        </View>
      );
    }

    if (slug === 'keluhan') {
      return (
        <View style={styles.stack}>
          <Text style={[styles.sectionTitle, { color: c.onSurface }]}>Sudah Terverifikasi</Text>
          <Text style={[styles.sectionSub, { color: c.onSurfaceVariant }]}>Pilih pasien untuk mencatat keluhan dan menentukan poli.</Text>
          {verifiedRegistrations.length === 0 ? <Empty label="Belum ada pasien yang siap diproses." /> : null}
        </View>
      );
    }

    if (slug === 'antrian') {
      return (
        <View style={styles.stack}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {DEFAULT_SERVICES.map((service) => {
              const active = service.id === serviceId;
              return (
                <TouchableOpacity key={service.id} onPress={() => setSelectedServiceId(service.id)} style={[styles.chip, { backgroundColor: active ? c.primary : c.surface, borderColor: active ? c.primary : c.outlineVariant }]}>
                  <Text style={[styles.chipText, { color: active ? c.onPrimary : c.onSurfaceVariant }]}>{service.name}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={[styles.servingCard, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
            <Text style={[styles.cardLabel, { color: c.onSurfaceVariant }]}>Sedang Dilayani · {activeService.name}</Text>
            <Text style={[styles.servingNumber, { color: c.primary }]}>{currentServing?.queueNumber ?? '---'}</Text>
            <Text style={[styles.currentName, { color: c.onSurface }]}>{currentServing?.patientName ?? 'Belum ada pasien'}</Text>
          </View>

          <Text style={[styles.sectionTitle, { color: c.onSurface }]}>Daftar Tunggu ({waitingQueues.length})</Text>
          {waitingQueues.length === 0 ? <Empty label="Tidak ada antrean menunggu." /> : null}
        </View>
      );
    }

    if (slug === 'riwayat') {
      return (
        <View style={styles.stack}>
          <View style={[styles.summaryCard, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
            <Text style={[styles.bigNumber, { color: c.primary }]}>{completedOrSkipped.length}</Text>
            <Text style={[styles.cardTitle, { color: c.onSurface }]}>Riwayat Hari Ini · {activeService.name}</Text>
            <Text style={[styles.cardDescription, { color: c.onSurfaceVariant }]}>Pasien yang sudah selesai dilayani atau tidak hadir.</Text>
          </View>
          {completedOrSkipped.length === 0 ? <Empty label="Belum ada riwayat untuk poli ini hari ini." /> : null}
        </View>
      );
    }

    return null;
  };

  const isWaiting = slug === 'antrian';
  const isVerified = slug === 'keluhan';
  const rows = isWaiting ? waitingQueues
    : slug === 'riwayat' ? completedOrSkipped
    : slug === 'cari-pasien' ? results
    : isVerified ? verifiedRegistrations
    : slug === 'verifikasi-pasien' ? pendingRegistrations : [];

  return (
    <FlatList<PatientModel | RegistrationModel | QueueModel>
      style={[styles.container, { backgroundColor: c.background }]}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      data={rows}
      keyExtractor={item => item.id}
      initialNumToRender={8}
      windowSize={7}
      ListHeaderComponent={<>
        <StaffHeader title={title} subtitle="Layanan pasien" />
        <View style={styles.body}>{renderBody()}</View>
      </>}
      renderItem={({ item, index }) => (
        <View style={styles.body}>
          {'queueNumber' in item ? (
            <QueueListItem queue={item} position={isWaiting ? index + 1 : undefined} />
          ) : 'patientId' in item ? (
            <RegistrationItem
              registration={item}
              actionLabel={isVerified ? 'KELOLA & PILIH POLI' : undefined}
              onVerify={() => isVerified ? openComplaint(item.id) : openRegistration(item.id, item.patientId)}
            />
          ) : <SearchResultCard patient={item} />}
        </View>
      )}
      ListFooterComponent={
        <View style={styles.body}>
          <OutlineButton label="Kembali ke dasbor" icon="chevron-back" onPress={() => router.dismissTo('/(staff)/dashboard')} />
          <Text style={[styles.footerUser, { color: c.outline }]}>Masuk sebagai {user?.displayName ?? 'Petugas'}</Text>
        </View>
      }
    />
  );
}

function Empty({ label }: { label: string }) {
  const c = useColors();
  return (
    <View style={[styles.emptyCard, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
      <Ionicons name="file-tray-outline" size={30} color={c.outline} />
      <Text style={[styles.emptyTitle, { color: c.onSurface }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 32 },
  body: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 20, gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  stack: { gap: 12 },
  cardTitle: { fontSize: 18, lineHeight: 24, fontWeight: '800' },
  cardDescription: { fontSize: 13, lineHeight: 20 },
  summaryCard: { borderRadius: 20, borderWidth: 1, padding: 18 },
  bigNumber: { fontSize: 36, lineHeight: 42, fontWeight: '800' },
  searchCard: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 10 },
  searchBox: { minHeight: 52, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, minWidth: 0, fontSize: 14, paddingVertical: 12 },
  resultCard: { borderRadius: 18, borderWidth: 1, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  resultIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  resultName: { fontSize: 15, fontWeight: '800' },
  resultMeta: { fontSize: 12, marginTop: 2 },
  resultStatus: { fontSize: 11, marginTop: 4, fontWeight: '700' },
  detailButton: { borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 11 },
  detailButtonText: { fontSize: 12, fontWeight: '800' },
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 22, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTitle: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
  emptyText: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  sectionTitle: { fontSize: 17, fontWeight: '800', lineHeight: 23 },
  sectionSub: { fontSize: 12, lineHeight: 18 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderWidth: 1.5, minHeight: 40, justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '600' },
  servingCard: { borderRadius: 22, borderWidth: 1, padding: 20, gap: 8 },
  cardLabel: { fontSize: 12, fontWeight: '700' },
  servingNumber: { fontSize: 42, lineHeight: 50, fontWeight: '800', letterSpacing: 2 },
  currentName: { fontSize: 15, lineHeight: 20, fontWeight: '600', marginBottom: 8 },
  footerUser: { textAlign: 'center', fontSize: 11, marginTop: 4 },
});
