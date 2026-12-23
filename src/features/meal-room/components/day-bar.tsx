import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { DialogContent } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { kcalLabel, macrosLabel } from "@/components/ui/meal-labels";
import { colors } from "@/components/ui/theme";
import { useDayMark } from "@/components/ui/use-day-mark";
import type { DayMeal } from "@/lib/data/meal-room";
import { mealTotals } from "@/shared/meal-nutrition";

import { styles } from "../styles";

// The day's totals and its check. A tap anywhere on it marks or unmarks the day.
export function DayBar({
  day,
  today,
  meals,
  isCompleted,
  isRefreshing,
  couldNotLoadCompleted,
  showDialog,
}: {
  day: string;
  today: string;
  // Undefined while they load, as is isCompleted.
  meals: DayMeal[] | undefined;
  isCompleted: boolean | undefined;
  isRefreshing: boolean;
  couldNotLoadCompleted: boolean;
  showDialog: (content: DialogContent) => void;
}) {
  const insets = useSafeAreaInsets();
  const { canMark, isBusy, isDisabled, askToConfirm } = useDayMark({
    day,
    today,
    meals,
    isCompleted,
    isRefreshing,
    showDialog,
  });
  const checkColor = isCompleted ? colors.onPrimary : colors.success;
  const totals = meals && mealTotals(meals.flatMap((meal) => meal.items));
  const kcal = totals && kcalLabel(totals);
  const macros = totals && macrosLabel(totals);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        [stateLabel(isCompleted, canMark), kcal, macros]
          .filter(Boolean)
          .join(", ") || "Loading"
      }
      disabled={isDisabled}
      accessibilityState={{ busy: isBusy }}
      onPress={askToConfirm}
      style={({ pressed }) => [
        styles.bar,
        { paddingBottom: 14 + insets.bottom },
        pressed && styles.barPressed,
      ]}
    >
      <View style={styles.barSide} />
      <View style={styles.totals}>
        {totals ? (
          <>
            <Text style={styles.totalKcal}>{kcal}</Text>
            <Text style={styles.small}>{macros}</Text>
          </>
        ) : null}
        {couldNotLoadCompleted ? (
          <Text style={styles.barError}>
            Couldn&apos;t load if this day is completed.
          </Text>
        ) : null}
      </View>
      {isCompleted === undefined ? (
        <View style={styles.barSide} />
      ) : (
        <View
          style={[
            styles.barSide,
            styles.check,
            isCompleted && styles.checkFilled,
          ]}
        >
          {isBusy ? (
            <ActivityIndicator testID="busy" color={checkColor} />
          ) : (
            <Icon name="check" size={26} color={checkColor} />
          )}
        </View>
      )}
    </Pressable>
  );
}

function stateLabel(isCompleted: boolean | undefined, canMark: boolean) {
  if (isCompleted === undefined) return undefined;
  if (isCompleted) return "Day completed";
  return canMark ? "Mark day completed" : "Day not completed";
}
