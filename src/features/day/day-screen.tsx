import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { startOfDay, useToday } from "@/lib/days";

export function DayScreen() {
  const today = useToday();

  return (
    <View>
      <Text>Today is:</Text>
      <Text>{startOfDay(today).toLocaleDateString()}</Text>
      <Text>You will never be younger, you have never been older</Text>
      <Link href="/meal-logger" style={styles.link}>
        Meal Logger
      </Link>
      <Link href="/meal-room" style={styles.link}>
        Meal Room
      </Link>
      <Link href="/weight-room" style={styles.link}>
        Weight Room
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  link: { fontSize: 16, color: "#2f6fed" },
});
