import { useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";

interface Item {
  mouse: string;
  keyboard: string;
  monitor: string;
}

const User_URL = "local";

function fetchUsers(): Promise<Item[]> {
  return fetch(User_URL).then((response) => response.json());
}

export default function UserApiScreen() {
  const [users, setUsers] = useState<Item[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        setUsers(await fetchUsers());
      } catch (e) {
        console.log(e);
        setTimeout(UserApiScreen, 3000);
      }
    };
    load();
  }, []);

  return (
    <FlatList
      data={users}
      keyExtractor={(item) => String(item.mouse)}
      renderItem={({ item }) => (
        <View>
          <Text>{item.mouse}</Text>
        </View>
      )}
    />
  );
}
