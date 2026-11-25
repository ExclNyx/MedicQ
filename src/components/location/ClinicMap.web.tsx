import { Text } from 'react-native';
import { useColors } from '@/hooks/useMedicQTheme';

/** react-native-maps tidak mendukung web; peta hanya tampil di Android/iOS. */
export function ClinicMap(_props: { coords: unknown }) {
  const c = useColors();
  return <Text style={{ color: c.onSurfaceVariant, fontSize: 12 }}>Peta tersedia di aplikasi Android/iOS.</Text>;
}
