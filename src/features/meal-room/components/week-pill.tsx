import { router } from "expo-router";
import { Pressable, Text } from "react-native";

import { Icon } from "@/components/ui/icon";

import { styles } from "../styles";

// Opens Weekly Meals on the current week.
export function WeekPill() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Week"
      accessibilityHint="Opens Weekly Meals"
      onPress={() => router.push("/weekly-meals")}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Icon name="calendar" size={18} />
      <Text style={styles.body}>Week</Text>
    </Pressable>
  );
}
