import Ionicons from '@expo/vector-icons/Ionicons';
import * as Network from "expo-network";
import { StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useMedicQTheme";

export function NetworkStatusBanner() {
  const c = useColors();
  const network = Network.useNetworkState();

  if (network.isConnected !== false && network.isInternetReachable !== false) return null;

  return (
    <View
      style={[styles.banner, { backgroundColor: c.errorContainer }]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons
        name="cloud-offline-outline"
        size={17}
        color={c.error}
      />

      <Text style={[styles.text, { color: c.error }]}>Koneksi terputus. Data mungkin belum diperbarui.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    minHeight: 34,
    paddingHorizontal: 14,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  text: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "700",
  },
});
