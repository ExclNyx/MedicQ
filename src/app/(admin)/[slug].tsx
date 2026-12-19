import { Redirect, useLocalSearchParams } from 'expo-router';
import { AdminReport } from '@/components/admin/AdminReport';
import { getServiceById } from '@/constants/poli-options';

export default function AdminServiceReport() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  if (!getServiceById(slug)) return <Redirect href="/(admin)/dashboard" />;
  return <AdminReport serviceId={slug} />;
}
