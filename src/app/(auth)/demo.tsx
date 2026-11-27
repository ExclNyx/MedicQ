import * as SecureStore from 'expo-secure-store';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { supabase, supabaseUrl } from '@/lib/supabase';
import { useColors } from '@/hooks/useMedicQTheme';

const TOKEN_KEY = 'medicq_module4_secure_vault_demo';

export default function ModuleFourDemoScreen() {
  const c = useColors();
  const [token, setToken] = useState('MedicQ-Secure-Token-Demo');
  const [storedToken, setStoredToken] = useState<string | null>(null);
  const [message, setMessage] = useState('Pilih aksi untuk menguji SecureStore.');
  const [loading, setLoading] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);

  const saveToken = async () => {
    if (!token.trim()) { setMessage('Isi token demo terlebih dahulu.'); return; }
    setLoading(true);
    try {
      await SecureStore.setItemAsync(TOKEN_KEY, token.trim());
      setMessage('Token demo berhasil disimpan menggunakan expo-secure-store.');
    } catch (error) {
      setMessage(`Gagal menyimpan token: ${(error as Error).message}`);
    } finally { setLoading(false); }
  };

  const loadToken = async () => {
    setLoading(true);
    try {
      const value = await SecureStore.getItemAsync(TOKEN_KEY);
      setStoredToken(value);
      setMessage(value ? 'Token berhasil dibaca dari penyimpanan.' : 'Token belum ditemukan.');
    } catch (error) {
      setMessage(`Gagal membaca token: ${(error as Error).message}`);
    } finally { setLoading(false); }
  };

  const deleteToken = async () => {
    setLoading(true);
    try {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      setStoredToken(null);
      setMessage('Token demo berhasil dihapus.');
    } catch (error) {
      setMessage(`Gagal menghapus token: ${(error as Error).message}`);
    } finally { setLoading(false); }
  };

  const testCloud = async () => {
    setCloudLoading(true);
    try {
      const { data, error } = await supabase.from('services').select('id, name').limit(1);
      if (error) throw error;
      setMessage(`Cloud bridge terhubung. Baris layanan yang terbaca: ${data?.length ?? 0}.`);
    } catch (error) {
      setMessage(`Cloud bridge gagal: ${(error as Error).message}. Jalankan supabase/schema.sql terlebih dahulu.`);
    } finally { setCloudLoading(false); }
  };

  return (
    <ScrollView contentContainerStyle={[styles.page, { backgroundColor: c.background }]}>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
        <Text style={[styles.eyebrow, { color: c.primary }]}>MODULE 4 · CODELAB 1</Text>
        <Text style={[styles.title, { color: c.onSurface }]}>Secure Vault Demo</Text>
        <Text style={[styles.caption, { color: c.onSurfaceVariant }]}>Simpan, baca, dan hapus token demo menggunakan expo-secure-store. Jangan gunakan password asli untuk demonstrasi ini.</Text>
        <TextInput value={token} onChangeText={setToken} autoCapitalize="none" style={[styles.input, { color: c.onSurface, borderColor: c.outlineVariant }]} placeholder="Token demo" placeholderTextColor={c.onSurfaceVariant} />
        <TouchableOpacity disabled={loading} style={[styles.button, { backgroundColor: c.primary }]} onPress={saveToken}><Text style={styles.buttonText}>Save Token</Text></TouchableOpacity>
        <TouchableOpacity disabled={loading} style={[styles.button, { backgroundColor: c.surfaceSoft }]} onPress={loadToken}><Text style={[styles.buttonText, { color: c.onSurface }]}>Load Token</Text></TouchableOpacity>
        <TouchableOpacity disabled={loading} style={[styles.button, { borderColor: c.outlineVariant, borderWidth: 1 }]} onPress={deleteToken}><Text style={[styles.buttonText, { color: c.onSurface }]}>Wipe Token</Text></TouchableOpacity>
        {loading ? <ActivityIndicator color={c.primary} /> : null}
        {storedToken ? <Text selectable style={[styles.result, { color: c.success }]}>Loaded: {storedToken}</Text> : null}
      </View>

      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.outlineVariant }]}>
        <Text style={[styles.eyebrow, { color: c.primary }]}>MODULE 4 · CODELAB 2</Text>
        <Text style={[styles.title, { color: c.onSurface }]}>Supabase Cloud Bridge</Text>
        <Text style={[styles.caption, { color: c.onSurfaceVariant }]}>Project URL dibaca dari environment variable, bukan ditulis langsung di source code.</Text>
        <Text selectable style={[styles.url, { color: c.onSurfaceVariant }]}>{supabaseUrl || 'URL Supabase belum diatur'}</Text>
        <TouchableOpacity disabled={cloudLoading} style={[styles.button, { backgroundColor: c.primary }]} onPress={testCloud}>
          <Text style={styles.buttonText}>{cloudLoading ? 'Checking…' : 'Test Cloud Bridge'}</Text>
        </TouchableOpacity>
        {cloudLoading ? <ActivityIndicator color={c.primary} /> : null}
      </View>

      <Text style={[styles.message, { color: c.onSurface }]}>{message}</Text>
      <Text style={[styles.caption, { color: c.onSurfaceVariant }]}>Catatan: di Android/iOS token disimpan pada Keychain/Keystore melalui SecureStore. Di web, SecureStore tidak tersedia sehingga SDK memakai storage browser.</Text>
      <TouchableOpacity onPress={() => router.back()} style={styles.back}><Text style={{ color: c.primary, fontWeight: '700' }}>Kembali</Text></TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, gap: 16, justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: 20, padding: 18, gap: 12 },
  eyebrow: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { fontSize: 22, fontWeight: '800' },
  caption: { fontSize: 12, lineHeight: 18 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 },
  button: { minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', padding: 10 },
  buttonText: { fontWeight: '800', color: '#ffffff' },
  result: { fontSize: 13, fontWeight: '700' },
  url: { fontSize: 11 },
  message: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  back: { alignItems: 'center', padding: 10 },
});
