import { createElement } from 'react';
import { CLINIC } from '@/constants/clinic';
import type { Coords } from '@/services/location.service';

/** Web: react-native-maps tidak jalan, jadi pakai embed OpenStreetMap (tanpa API key). */
export function ClinicMap(_props: { coords: Coords | null }) {
  const d = 0.006;
  const bbox = [CLINIC.longitude - d, CLINIC.latitude - d, CLINIC.longitude + d, CLINIC.latitude + d].join(',');
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${CLINIC.latitude},${CLINIC.longitude}`;
  return createElement('iframe', {
    src,
    title: 'Peta puskesmas',
    style: { width: '100%', height: 220, border: 0, borderRadius: 16 },
  });
}
