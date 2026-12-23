import { router } from "expo-router";
import { Pressable, Text } from "react-native";

import { colors } from "@/components/ui/theme";
import type { DayMeal } from "@/lib/data/meal-room";
import { longDate } from "@/lib/days";
import { mealTotals } from "@/shared/meal-nutrition";

import { kcalLabel, macrosLabel, mealCount, weekdayDate } from "../format";
import { styles } from "../styles";
import type { WeekDay } from "../weekly-meals-screen";

// A day's name and totals, on top of its column. Opens it in the Meal Room.
export function WeekDayHeader({
  weekDay: { day, state },
  isToday,
  meals,
}: {
  weekDay: WeekDay;
  isToday: boolean;
  // Undefined while they load.
  meals: DayMeal[] | undefined;
}) {
  const isFuture = state === "future";
  const totals =
    meals && !isFuture ? mealTotals(meals.flatMap((meal) => meal.items)) : null;
  const count = meals && mealCount(meals.length);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        longDate(day),
        state === "completed" && "completed",
        totals && [count, kcalLabel(totals), macrosLabel(totals)].join(", "),
      ]
        .filter(Boolean)
        .join(", ")}
      accessibilityHint={
        isFuture ? undefined : "Opens the day in the Meal Room"
      }
      accessibilityState={{ disabled: isFuture }}
      disabled={isFuture}
      onPress={() => router.push({ pathname: "/meal-room", params: { day } })}
      style={({ pressed }) => [
        styles.weekHeader,
        styles[`${state}Day`],
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.bold, isToday && { color: colors.primary }]}>
        {weekdayDate(day)}
      </Text>
      {totals ? (
        <>
          <Text style={styles.weekSmall}>
            {/* No-break spaces, so a narrow column wraps only after the dot. */}
            {`${count} · ${kcalLabel(totals)}`.replace(/(?<!·) /g, "\u00a0")}
          </Text>
          <Text style={styles.weekSmall}>{macrosLabel(totals)}</Text>
        </>
      ) : null}
    </Pressable>
  );
}
