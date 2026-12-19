import { useEffect, useRef } from 'react';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform, StyleSheet, Text } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { CLINIC } from '@/constants/clinic';
import { useColors } from '@/hooks/useMedicQTheme';
import type { Coords } from '@/services/location.service';

/** Task 2: peta, marker puskesmas, lingkaran geofence, dan posisi pasien. */
export function ClinicMap({ coords }: { coords: Coords | null }) {
  const c = useColors();
  const ref = useRef<MapView>(null);

  // Camera: tampilkan puskesmas + pasien sekaligus.
  useEffect(() => {
    if (!coords) return;
    ref.current?.fitToCoordinates([CLINIC, coords], {
      edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
      animated: true,
    });
  }, [coords]);

  if (Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient &&
      !Constants.expoConfig?.extra?.androidMapsEnabled) {
    return <Text style={{ color: c.onSurfaceVariant }}>Peta belum tersedia. Jarak tetap dihitung dari GPS.</Text>;
  }

  return (
    <MapView
      ref={ref}
      style={styles.map}
      initialRegion={{ latitude: CLINIC.latitude, longitude: CLINIC.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
      showsUserLocation={!!coords}
      showsMyLocationButton={!!coords}
    >
      <Marker coordinate={CLINIC} title={CLINIC.name} />
      <Circle center={CLINIC} radius={CLINIC.radius} strokeColor={c.primary} fillColor={c.focusGlow} />
    </MapView>
  );
}

const styles = StyleSheet.create({ map: { height: 220, borderRadius: 16, overflow: 'hidden' } });
