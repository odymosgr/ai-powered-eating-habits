import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { DialogContent } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { colors } from "@/components/ui/theme";
import type { DayMeal } from "@/lib/data/meal-room";
import { isInWeekToLog } from "@/lib/days";
import { mealTotals } from "@/shared/meal-nutrition";

import { useMarkDay } from "../api";
import {
  kcalLabel,
  macrosLabel,
  mealCount as mealCountLabel,
  monthDay,
  weekdayName,
} from "../format";
import { styles } from "../styles";

// The day's totals and its check. A tap anywhere on it marks or unmarks the
// day, once the day's meals and state are read: right after a log, the ones on
// screen are old.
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
  const { mark, isPending } = useMarkDay();
  const canMark = isInWeekToLog(day, today);
  // Read-only days have nothing to wait for.
  const isBusy = canMark && (isRefreshing || isPending);
  const checkColor = isCompleted ? colors.onPrimary : colors.success;
  const totals = meals && mealTotals(meals.flatMap((meal) => meal.items));
  const kcal = totals && kcalLabel(totals);
  const macros = totals && macrosLabel(totals);

  const name = weekdayName(day);
  const date = monthDay(day);

  function save(completed: boolean) {
    mark(day, completed, {
      onSuccess: completed
        ? () =>
            showDialog({
              icon: "check",
              title: `${name} is completed`,
              message: `${date}\nNice work logging the whole day.`,
              actions: [{ label: "OK", kind: "confirm" }],
            })
        : undefined,
      onError: (retry) =>
        showDialog({
          icon: "check",
          title: completed
            ? `Couldn't mark ${name} completed`
            : `Couldn't unmark ${name}`,
          message: date,
          actions: [
            { label: "Try again", kind: "confirm", onPress: retry },
            { label: "Cancel", kind: "cancel" },
          ],
        }),
    });
  }

  function askToConfirm(mealCount: number) {
    if (isCompleted) {
      showDialog({
        icon: "check",
        title: `Unmark ${name}?`,
        message: `${date}\nIt will no longer count as a completed day.`,
        actions: [
          { label: "Unmark", kind: "confirm", onPress: () => save(false) },
          { label: "Cancel", kind: "cancel" },
        ],
      });
      return;
    }
    const isFasting = mealCount === 0;
    showDialog({
      icon: "check",
      title: isFasting ? "Fasting day" : `Mark ${name} completed?`,
      message: isFasting
        ? `${date}\nNo meals are logged.\nMark it completed anyway?`
        : `${date}\n${mealCountLabel(mealCount)} · ${kcal}`,
      actions: [
        { label: "Mark completed", kind: "confirm", onPress: () => save(true) },
        { label: "Cancel", kind: "cancel" },
      ],
    });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        [stateLabel(isCompleted, canMark), kcal, macros]
          .filter(Boolean)
          .join(", ") || "Loading"
      }
      disabled={!canMark || !meals || isCompleted === undefined || isBusy}
      accessibilityState={{ busy: isBusy }}
      onPress={() => meals && askToConfirm(meals.length)}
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
