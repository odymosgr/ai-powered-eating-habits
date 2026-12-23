import { ActivityIndicator, Pressable, Text, View } from "react-native";

import type { DialogContent } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import {
  kcalLabel,
  macrosLabel,
  mealCountLabel,
} from "@/components/ui/meal-labels";
import { colors } from "@/components/ui/theme";
import { useDayMark } from "@/components/ui/use-day-mark";
import { useCompletedDays, useDayMeals } from "@/lib/meal-queries";
import { mealTotals } from "@/shared/meal-nutrition";

import { styles } from "../styles";

// A day's totals and its check. A tap marks or unmarks the day.
export function DayTile({
  label,
  day,
  today,
  showDialog,
}: {
  label: string;
  day: string;
  today: string;
  showDialog: (content: DialogContent) => void;
}) {
  const meals = useDayMeals(day);
  const completedDays = useCompletedDays(day, day);
  const isCompleted = completedDays.data?.includes(day);
  const { isBusy, isDisabled, askToConfirm } = useDayMark({
    day,
    today,
    meals: meals.data,
    isCompleted,
    isRefreshing: meals.isFetching || completedDays.isFetching,
    showDialog,
  });
  const checkColor = isCompleted ? colors.onPrimary : colors.success;
  const totals =
    meals.data && mealTotals(meals.data.flatMap((meal) => meal.items));
  const count = meals.data && mealCountLabel(meals.data.length);
  const kcal = totals && kcalLabel(totals);
  const macros = totals && macrosLabel(totals);
  // Only without data: what's on screen stays when a refetch fails.
  const noMeals = meals.data
    ? null
    : meals.isError
      ? "Couldn't load your meals."
      : "Loading…";
  const state = completedDays.isError
    ? "Couldn't load if this day is completed."
    : isCompleted === undefined
      ? null
      : isCompleted
        ? "Completed"
        : "Tap to mark completed";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, noMeals, count, kcal, macros, state]
        .filter(Boolean)
        .join(", ")}
      accessibilityState={{ busy: isBusy }}
      disabled={isDisabled}
      onPress={askToConfirm}
      style={({ pressed }) => [
        styles.tile,
        isCompleted && styles.completedTile,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.check, isCompleted && styles.checkFilled]}>
        {isBusy ? (
          <ActivityIndicator color={checkColor} />
        ) : isCompleted === undefined ? null : (
          <Icon name="check" size={28} color={checkColor} />
        )}
      </View>
      <Text style={styles.tileTitle}>{label}</Text>
      {noMeals ? (
        <Text style={[styles.tileLine, meals.isError && styles.error]}>
          {noMeals}
        </Text>
      ) : (
        <>
          <Text style={styles.tileLine}>
            {count} · {kcal}
          </Text>
          <Text style={styles.tileLine}>{macros}</Text>
        </>
      )}
      {state ? (
        <Text style={[styles.tileState, completedDays.isError && styles.error]}>
          {state}
        </Text>
      ) : null}
    </Pressable>
  );
}
