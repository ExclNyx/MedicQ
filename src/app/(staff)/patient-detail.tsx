import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, useEffect } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OutlineButton } from '@/components/ui/OutlineButton';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { StaffHeader } from '@/components/ui/StaffHeader';
import { useColors } from '@/hooks/useMedicQTheme';
import { patientService } from '@/services/patient.service';
import { registrationRepository } from '@/services/registration.repository';
import { registrationService } from '@/services/registration.service';
import { getReferralUrl } from '@/services/referral.service';
import { PatientModel, RegistrationModel } from '@/types';
import { useAuthStore } from '@/hooks/useAuthStore';

export default function PatientDetailScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { id, regId } = useLocalSearchParams();
  const { user } = useAuthStore();

  const [patient, setPatient] = useState<PatientModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [registration, setRegistration] = useState<RegistrationModel | null>(null);
  const [openingReferral, setOpeningReferral] = useState(false);

  useEffect(() => {
    if (!id || typeof id !== 'string') return;
    patientService.getProfile(id).then(p => {
      setPatient(p);
      setLoading(false);
    }).catch(err => {
      Alert.alert('Gagal', 'Gagal memuat profil pasien');
      setLoading(false);
    });
  }, [id]);

  // Data kunjungan: lokasi check-in + surat rujukan yang disimpan pasien saat mendaftar.
  useEffect(() => {
    if (!regId || typeof regId !== 'string') return;
    registrationRepository.getById(regId).then(setRegistration).catch(() => setRegistration(null));
  }, [regId]);

  const openReferral = async () => {
    if (!registration?.referralPath) return;
    setOpeningReferral(true);
    try {
      await WebBrowser.openBrowserAsync(await getReferralUrl(registration.referralPath));
    } catch (e: any) {
      Alert.alert('Gagal', e?.message || 'Surat rujukan tidak dapat dibuka.');
    } finally {
      setOpeningReferral(false);
    }
  };

  const handleVerify = async () => {
    if (!regId || typeof regId !== 'string' || !user?.uid) return;
    setVerifyLoading(true);
    try {
      await registrationService.verifyPatient(regId, user.uid);
      Alert.alert('Identitas Terverifikasi', 'Lanjut pencatatan keluhan & penentuan poli.', [
        {
          text: 'Lanjut',
          onPress: () => router.replace(`/(staff)/complaint-form?regId=${regId}`),
        },
      ]);
    } catch (e: any) {
      Alert.alert('Gagal', e.message);
    } finally {
      setVerifyLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.flex, styles.centeredContainer, { backgroundColor: c.background }]}>
        <Text style={[styles.centeredText, { color: c.onSurface }]}>Memuat...</Text>
      </View>
    );
  }

  if (!patient) {
    return (
      <View style={[styles.flex, styles.centeredContainer, { backgroundColor: c.background }]}>
        <Text style={[styles.centeredText, { color: c.onSurface }]}>Pasien tidak ditemukan</Text>
      </View>
    );
  }

  const dob = patient.dateOfBirth instanceof Date ? patient.dateOfBirth : new Date(patient.dateOfBirth as any);
  const dobText = !isNaN(dob.getTime())
    ? `${dob.getDate().toString().padStart(2, '0')}-${(dob.getMonth() + 1).toString().padStart(2, '0')}-${dob.getFullYear()}`
    : '-';

  const IDENTITY_ROWS: { label: string; value: string }[] = [
    { label: 'NIK', value: patient.nik },
    { label: 'Nama Lengkap', value: patient.fullName },
    { label: 'Tanggal Lahir', value: dobText },
    { label: 'Jenis Kelamin', value: patient.gender === 'male' ? 'Laki-laki' : 'Perempuan' },
    { label: 'Alamat', value: patient.address },
    { label: 'No. HP', value: patient.phoneNumber },
  ];

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: 32 + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <StaffHeader title="Verifikasi Pasien" subtitle="Cocokkan data diri dengan KTP" />

        <View style={styles.body}>
          {/* Ringkasan pasien */}
          <View
            style={[
              styles.card,
              styles.identityCard,
              {
                backgroundColor: c.surface,
                borderColor: c.cardBorder,
                shadowColor: c.primaryDeep,
              },
            ]}
          >
            <View style={[styles.avatar, { backgroundColor: c.primaryContainer }]}>
              <Ionicons name="person-outline" size={28} color={c.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.identityLabel, { color: c.onSurfaceVariant }]}>
                Nama Pasien
              </Text>
              <Text style={[styles.identityName, { color: c.onSurface }]}>
                {patient.fullName}
              </Text>
              <View style={styles.tagRow}>
                <View
                  style={[
                    styles.tag,
                    {
                      backgroundColor: c.primaryContainer,
                    },
                  ]}
                >
                  <Ionicons
                    name={'phone-portrait-outline'}
                    size={12}
                    color={c.primary}
                  />
                  <Text
                    style={[
                      styles.tagText,
                      {
                        color: c.onPrimaryContainer,
                      },
                    ]}
                  >
                    {'Melalui Aplikasi'}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Data identitas */}
          <View
            style={[
              styles.card,
              { backgroundColor: c.surface, borderColor: c.cardBorder },
            ]}
          >
            <Text style={[styles.cardTitle, { color: c.onSurface }]}>
              Data Identitas
            </Text>
            <Text style={[styles.cardDesc, { color: c.onSurfaceVariant }]}>
              Pastikan data sesuai kartu identitas sebelum memverifikasi.
            </Text>

            {IDENTITY_ROWS.map((row, index) => (
              <View
                key={row.label}
                style={[
                  styles.row,
                  index < IDENTITY_ROWS.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: c.outlineVariant,
                  },
                ]}
              >
                <Text style={[styles.rowLabel, { color: c.onSurfaceVariant }]}>
                  {row.label}
                </Text>
                <Text style={[styles.rowValue, { color: c.onSurface }]} numberOfLines={2}>
                  {row.value}
                </Text>
              </View>
            ))}
          </View>

          {/* Data kunjungan dari pendaftaran pasien */}
          {registration ? (
            <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.cardBorder }]}>
              <Text style={[styles.cardTitle, { color: c.onSurface }]}>Data Kunjungan</Text>
              <View style={[styles.row, { borderBottomWidth: 1, borderBottomColor: c.outlineVariant }]}>
                <Text style={[styles.rowLabel, { color: c.onSurfaceVariant }]}>Lokasi saat daftar</Text>
                <Text style={[styles.rowValue, { color: c.onSurface }]}>
                  {registration.checkinDistance != null ? `${registration.checkinDistance} m dari puskesmas` : 'Tidak tercatat'}
                </Text>
              </View>
              <View style={styles.row}>
                <Text style={[styles.rowLabel, { color: c.onSurfaceVariant }]}>Surat rujukan</Text>
                <Text style={[styles.rowValue, { color: c.onSurface }]} numberOfLines={2}>
                  {registration.referralName ?? 'Tidak dilampirkan'}
                </Text>
              </View>
              {registration.referralPath ? (
                <OutlineButton label="Buka Surat Rujukan" icon="document-text-outline" onPress={openReferral} disabled={openingReferral} />
              ) : null}
            </View>
          ) : null}

          <PrimaryButton label="VERIFIKASI & LANJUT" onPress={handleVerify} loading={verifyLoading} />
          <OutlineButton
            label="Kembali"
            icon="chevron-back"
            tone="danger"
            onPress={() => router.back()}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centeredContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  centeredText: { textAlign: 'center' },
  scroll: { flexGrow: 1 },
  body: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    paddingHorizontal: 20,
    marginTop: -40,
    gap: 16,
  },

  card: {
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  identityCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  identityLabel: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  identityName: {
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
    lineHeight: 26,
  },
  tagRow: { flexDirection: 'row', marginTop: 8, gap: 6 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 14,
    flexShrink: 1,
  },

  cardTitle: { fontSize: 16, fontWeight: '700', lineHeight: 22 },
  cardDesc: { fontSize: 12, lineHeight: 16, marginTop: 4, marginBottom: 12 },

  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 12,
  },
  rowLabel: { fontSize: 13, fontWeight: '500', lineHeight: 18, flexShrink: 0 },
  rowValue: {
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    textAlign: 'right',
    flex: 1,
  },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  chipText: { fontSize: 12, fontWeight: '700', lineHeight: 16 },

  noteBox: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    marginTop: 12,
    borderRadius: 12,
    borderLeftWidth: 4,
    padding: 12,
  },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18 },
});
