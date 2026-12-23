import { router } from "expo-router";
import { Pressable, Text } from "react-native";

import { Icon } from "@/components/ui/icon";
import { useBodyweights } from "@/lib/queries";

import { styles } from "../styles";

// The day's bodyweight. Opens the Weight Room on the week holding the day.
export function BodyweightPill({ day }: { day: string }) {
  const { data } = useBodyweights();
  const bodyweight = data?.find((entry) => entry.day === day);
  // Until the bodyweights load, the day may have one.
  const label = !data
    ? "Weight"
    : bodyweight
      ? `${bodyweight.weightKg} kg`
      : "No weight";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Opens the Weight Room"
      onPress={() => router.push({ pathname: "/weight-room", params: { day } })}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Icon name="scale" size={18} />
      <Text style={styles.body}>{label}</Text>
    </Pressable>
  );
}
