//Nama: Excl Radit Pratama
//NIM: 202410370110070

import { useState } from "react";
import { Alert, Button, Platform, TextInput, View } from "react-native";
import { supabase } from "@/lib/supabase";

const notify = (title: string, message?: string) => {
  if (Platform.OS === "web")
    window.alert(message ? `${title}: ${message}` : title);
  else Alert.alert(title, message);
};
export default function NotesScreen() {
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);

  const save = async () => {
    if (loading) return;

    if (!content.trim()) {
      notify("Gagal", "Teks tidak boleh kosong.");
      return;
    }

    setLoading(true);
    const { error } = await supabase
      .from("notes")
      .insert({ content: content.trim() });
    setLoading(false);

    if (error) {
      notify("Gagal", error.message);
    } else {
      notify("Berhasil");
      setContent("");
    }
  };
  return (
    <View>
      <TextInput
        value={content}
        onChangeText={setContent}
        placeholder="Tulis sesuatu"
      />
      <Button title="Simpan" onPress={save} disabled={loading} />
    </View>
  );
}
