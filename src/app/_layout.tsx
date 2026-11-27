import * as Network from "expo-network";
import { Redirect, Stack, useRouter, useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { ThemeProvider, useColors } from "../hooks/useMedicQTheme";

function NetworkStatusBanner() {
  const c = useColors();
  const [network, setNetwork] = useState<Awaited<
    ReturnType<typeof Network.getNetworkStateAsync>
  > | null>(null);

  useEffect(() => {
    let active = true;

    const updateNetwork = (
      state: Awaited<ReturnType<typeof Network.getNetworkStateAsync>>,
    ) => {
      if (active) setNetwork(state);
    };

    Network.getNetworkStateAsync()
      .then(updateNetwork)
      .catch(() => {
        if (active) setNetwork(null);
      });

    const subscription = Network.addNetworkStateListener(updateNetwork);

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  if (!network) return null;

  const offline =
    network.isConnected === false ||
    network.isInternetReachable === false ||
    network.type === Network.NetworkStateType.NONE;

  const color = offline ? c.error : c.success;
  const backgroundColor = offline ? c.errorContainer : c.successBg;

  return (
    <View
      style={[styles.networkBanner, { backgroundColor }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="text"
    >
      <View style={[styles.networkDot, { backgroundColor: color }]} />
      <Text style={[styles.networkText, { color }]}>
        {offline
          ? "Offline — Periksa koneksi internet"
          : "Online — Koneksi tersedia"}
      </Text>
    </View>
  );
}

function RouteGuard() {
  const { user, isLoading, isInitialized } = useAuth();
  const segments = useSegments() as string[];
  const router = useRouter();
  const c = useColors();
  const root = segments[0];
  const second = segments[1];
  const isAuthGroup = root === "(auth)";
  const isPublicAuthRoute =
    isAuthGroup &&
    (second === "login" || second === "register" || second === "demo");
  const isLoginOrRegister =
    isAuthGroup && (second === "login" || second === "register");
  const needsAuthentication =
    root !== "explore" && root !== "display" && !isPublicAuthRoute;

  useEffect(() => {
    if (!isInitialized || isLoading) return;

    if (!user && needsAuthentication) return; // Redirect direnderkan di bawah setelah status sesi diketahui.

    if (
      user &&
      (root === "(patient)" ||
        root === "(staff)" ||
        root === "(admin)" ||
        root === "index")
    ) {
      if (root === "(patient)" && user.role !== "patient") {
        router.replace(
          user.role === "admin" ? "/(admin)/dashboard" : "/(staff)/dashboard",
        );
      } else if (root === "(staff)" && user.role !== "staff") {
        router.replace(
          user.role === "admin"
            ? "/(admin)/dashboard"
            : "/(auth)/patient-access",
        );
      } else if (root === "(admin)" && user.role !== "admin") {
        router.replace(
          user.role === "staff"
            ? "/(staff)/dashboard"
            : "/(auth)/patient-access",
        );
      } else if (root === "index") {
        router.replace(
          user.role === "admin"
            ? "/(admin)/dashboard"
            : user.role === "staff"
              ? "/(staff)/dashboard"
              : "/(auth)/patient-access",
        );
      }
      return;
    }

    if (user && isLoginOrRegister) {
      router.replace(
        user.role === "admin"
          ? "/(admin)/dashboard"
          : user.role === "staff"
            ? "/(staff)/dashboard"
            : "/(auth)/patient-access",
      );
      return;
    }

    // Halaman profil/pendaftaran dalam grup auth hanya untuk role pasien.
    if (user && isAuthGroup && !isPublicAuthRoute && user.role !== "patient") {
      router.replace(
        user.role === "admin" ? "/(admin)/dashboard" : "/(staff)/dashboard",
      );
    }
  }, [
    isInitialized,
    isLoading,
    user?.uid,
    user?.role,
    root,
    second,
    isLoginOrRegister,
    isAuthGroup,
    isPublicAuthRoute,
    needsAuthentication,
    router,
  ]);

  if (!isInitialized || isLoading) {
    return (
      <View style={[styles.authLoading, { backgroundColor: c.background }]}>
        <ActivityIndicator size="large" color={c.primary} />
      </View>
    );
  }

  if (!user && needsAuthentication) return <Redirect href="/(auth)/login" />;
  return <RootStack />;
}

function RootStack() {
  const c = useColors();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: c.background },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" options={{ animation: "fade" }} />
      <Stack.Screen name="(patient)" options={{ animation: "fade" }} />
      <Stack.Screen name="(staff)" options={{ animation: "fade" }} />
      <Stack.Screen name="(admin)" options={{ animation: "fade" }} />
      <Stack.Screen name="display" options={{ animation: "fade" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <View style={styles.root}>
          <NetworkStatusBanner />
          <View style={styles.content}>
            <RouteGuard />
          </View>
        </View>
      </AuthProvider>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  authLoading: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: {
    flex: 1,
  },
  networkBanner: {
    minHeight: 32,
    paddingHorizontal: 14,
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  networkDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  networkText: {
    fontSize: 12,
    fontWeight: "700",
  },
});
