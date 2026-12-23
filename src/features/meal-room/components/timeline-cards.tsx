import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { PART_OF_DAY_LABELS } from "@/components/ui/meal-answers";
import { kcalLabel, macrosLabel } from "@/components/ui/meal-labels";
import { colors } from "@/components/ui/theme";
import type { DayMeal } from "@/lib/data/meal-room";
import { mealTotals } from "@/shared/meal-nutrition";

import { clockTime } from "../format";
import { styles } from "../styles";

// A meal's card on the timeline. Opens its Meal details view.
export function MealEventCard({ meal }: { meal: DayMeal }) {
  const totals = mealTotals(meal.items);
  // An approximate time shows as the part of the day it came from.
  const time = meal.partOfDay
    ? PART_OF_DAY_LABELS[meal.partOfDay]
    : clockTime(meal.minute);
  const heading = [time, meal.name, kcalLabel(totals)];
  const details = [...meal.mainItems, macrosLabel(totals)];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[...heading, ...details].join(", ")}
      onPress={() =>
        router.push({ pathname: "/meal-details", params: { id: meal.id } })
      }
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <Parts parts={heading} isBold />
      <Parts parts={details} />
    </Pressable>
  );
}

// The open log thread's card. Continues it in the Meal Logger.
export function UnfinishedCard({ minute }: { minute: number }) {
  const parts = [clockTime(minute), "Unfinished meal"];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={parts.join(", ")}
      onPress={() => router.push("/meal-logger")}
      style={({ pressed }) => [
        styles.card,
        styles.unfinishedCard,
        pressed && styles.pressed,
      ]}
    >
      <Icon name="pencil" size={18} color={colors.primary} />
      <Parts parts={parts} isBold />
    </Pressable>
  );
}

// Parts joined by dots, each its own text, so a line wraps only between them.
function Parts({ parts, isBold }: { parts: string[]; isBold?: boolean }) {
  return (
    <View style={styles.parts}>
      {parts.map((part, i) => (
        <Text key={i} style={isBold ? styles.bold : styles.body}>
          {part}
          {i < parts.length - 1 ? " · " : ""}
        </Text>
      ))}
    </View>
  );
}
