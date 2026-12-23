import { OutlineButton } from "@/components/ui/OutlineButton";
import { getFirebaseErrorMessage } from "@/services/errorMessages";
import { PatientHeader } from "@/components/ui/PatientHeader";
import { useAuthStore } from "@/hooks/useAuthStore";
import { useColors } from "@/hooks/useMedicQTheme";
import { registrationService } from "@/services/registration.service";
import type { RegistrationModel } from "@/types";
import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from "date-fns";
import { id } from "date-fns/locale";
import { useEffect, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Parse "YYYY-MM-DD" sebagai tanggal lokal (hindari geser timezone UTC). */
function parseLocalDate(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y ?? 1, (m ?? 1) - 1, d ?? 1);
}

/** Label dan warna badge sesuai status pendaftaran yang sebenarnya. */
function statusPresentation(
  status: RegistrationModel["status"],
  c: ReturnType<typeof useColors>,
): { label: string; color: string; bg: string } {
  switch (status) {
    case "COMPLETED":
      return {
        label: "Selesai",
        color: c.statusCompleted,
        bg: c.statusCompletedBg,
      };
    case "CANCELLED":
      return {
        label: "Dibatalkan",
        color: c.statusSkipped,
        bg: c.statusSkippedBg,
      };
    case "QUEUED":
      return {
        label: "Dalam Antrean",
        color: c.statusCalled,
        bg: c.statusCalledBg,
      };
    case "VERIFIED":
      return {
        label: "Terverifikasi",
        color: c.statusServing,
        bg: c.statusServingBg,
      };
    default:
      return {
        label: "Menunggu Verifikasi",
        color: c.statusWaiting,
        bg: c.statusWaitingBg,
      };
  }
}

export default function HistoryScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const user = useAuthStore(state => state.user);
  const [revision, setRevision] = useState(0);

  const [history, setHistory] = useState<RegistrationModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.uid) return;
    let active = true;

    registrationService
      .getHistory(user.uid)
      .then((items) => {
        if (active) setHistory(items);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(getFirebaseErrorMessage(error));
        setHistory([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.uid, revision]);

  return (
    <View style={[styles.flex, { backgroundColor: c.background }]}>
      {/* Header fixed di luar list — tidak di-scroll, tidak bisa ketimpa kartu */}
      <PatientHeader
        title="Riwayat Kunjungan"
        subtitle="Catatan kunjungan Anda ke puskesmas"
      />

      <FlatList
        data={history}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: 32 + insets.bottom },
        ]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <Text style={[styles.count, { color: c.onSurfaceVariant }]}>
            {loadError ? null : loading ? "Memuat..." : `${history.length} kunjungan terbaru`}
          </Text>
        }
        ListEmptyComponent={loading ? undefined :
          <View style={styles.empty}>
            <View
              style={[styles.emptyIcon, { backgroundColor: c.surfaceSoft }]}
            >
              <Ionicons name="file-tray-outline" size={32} color={c.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: c.onSurface }]}>
              {loadError ? "Riwayat belum dapat dimuat" : "Belum ada riwayat"}
            </Text>
            <Text style={[styles.emptyText, { color: c.onSurfaceVariant }]}>
              {loadError ??
                "Kunjungan Anda akan muncul di sini setelah mendaftar."}
            </Text>
            {loadError ? <OutlineButton label="Coba lagi" onPress={() => {
              setLoading(true);
              setLoadError(null);
              setRevision(n => n + 1);
            }} /> : null}
          </View>
        }
        renderItem={({ item }) => {
          const dateLabel = format(
            parseLocalDate(item.visitDate),
            "d MMMM yyyy",
            {
              locale: id,
            },
          );
          const badge = statusPresentation(item.status, c);
          return (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: c.surface,
                  borderColor: c.cardBorder,
                  shadowColor: c.primaryDeep,
                },
              ]}
            >
              <View style={[styles.accent, { backgroundColor: c.primary }]} />
              <View style={styles.cardInner}>
                <View style={styles.cardHeader}>
                  <View style={styles.dateRow}>
                    <View
                      style={[
                        styles.dateIcon,
                        { backgroundColor: c.surfaceSoft },
                      ]}
                    >
                      <Ionicons
                        name="calendar-outline"
                        size={16}
                        color={c.primary}
                      />
                    </View>
                    <Text style={[styles.date, { color: c.onSurface }]}>
                      {dateLabel}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                    <Text
                      style={{
                        fontSize: 11,
                        color: badge.color,
                        fontWeight: "600",
                      }}
                    >
                      {badge.label}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.divider,
                    { backgroundColor: c.outlineVariant },
                  ]}
                />

                <View style={styles.metaRow}>
                  <Ionicons
                    name="medkit-outline"
                    size={14}
                    color={c.onSurfaceVariant}
                  />
                  <Text
                    style={[styles.metaLabel, { color: c.onSurfaceVariant }]}
                  >
                    Poli Tujuan
                  </Text>
                  <Text style={[styles.metaValue, { color: c.onSurface }]}>
                    {item.serviceName ?? "Belum ditentukan"}
                  </Text>
                </View>

                <View style={styles.chips}>
                  <Text
                    style={[styles.chipsLabel, { color: c.onSurfaceVariant }]}
                  >
                    Keluhan
                  </Text>
                  <View style={styles.chipsRow}>
                    {item.complaints.length === 0 ? (
                      <Text
                        style={[
                          styles.metaLabel,
                          { color: c.onSurfaceVariant },
                        ]}
                      >
                        Belum dicatat petugas
                      </Text>
                    ) : null}
                    {item.complaints.map((complaint) => (
                      <View
                        key={complaint}
                        style={[
                          styles.chip,
                          { backgroundColor: c.primaryContainer },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: c.onPrimaryContainer },
                          ]}
                        >
                          {complaint}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingTop: 8 },
  count: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
    marginBottom: 12,
    marginHorizontal: 20,
  },

  card: {
    flexDirection: "row",
    borderRadius: 24,
    marginHorizontal: 20,
    marginBottom: 14,
    borderWidth: 1,
    overflow: "hidden",
    elevation: 2,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    flexShrink: 0,
  },
  accent: { width: 4 },
  cardInner: { flex: 1, padding: 16, minWidth: 0 },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  dateIcon: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  date: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
    flexShrink: 1,
  },
  divider: { height: 1, marginVertical: 12 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  metaLabel: {
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
    flexShrink: 1,
  },
  metaValue: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
    flexShrink: 1,
  },
  chips: { marginTop: 12 },
  chipsLabel: {
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 16,
    marginBottom: 8,
  },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    flexShrink: 0,
  },
  chipText: { fontSize: 12, fontWeight: "600", lineHeight: 16 },

  empty: { alignItems: "center", paddingTop: 48, paddingHorizontal: 32 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 22,
    textAlign: "center",
    alignSelf: "stretch",
    marginBottom: 6,
  },
  emptyText: {
    fontSize: 13,
    textAlign: "center",
    alignSelf: "stretch",
    lineHeight: 20,
  },
});
