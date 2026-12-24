import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuthStore } from "@/hooks/useAuthStore";
import { useColors } from "@/hooks/useMedicQTheme";

/** Pintu masuk "/": tunggu sesi dipulihkan, lalu arahkan sesuai role. */
export default function Index() {
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  if (!isInitialized) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.background,
        }}
      >
        <ActivityIndicator size="large" color={c.primary} />
      </View>
    );
  }

  if (!user) return <Redirect href="/(auth)/login" />;
  if (user.role === "admin") return <Redirect href="/(admin)/dashboard" />;
  if (user.role === "staff") return <Redirect href="/(staff)/dashboard" />;
  return <Redirect href="/(auth)/patient-access" />;
}
