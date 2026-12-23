import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import type { DialogContent } from "@/components/ui/dialog";
import { outsideWeekDialog } from "@/components/ui/outside-week";
import { replacingLine } from "@/components/ui/replacing-line";
import { saveFailedDialog } from "@/components/ui/save-failed-dialog";
import type { LoggedMeal } from "@/lib/data/meal-log";
import {
  isInWeekToLog,
  longDate,
  todayNow,
  useToday,
  weekdayName,
} from "@/lib/days";
import { useCompletedDays } from "@/lib/meal-queries";

import type { useRemoveMeal } from "../api";
import { styles } from "../styles";

// What can be done with a logged meal: it's never edited (plan §3.3).
export function MealActions({
  meal,
  removal,
  showDialog,
}: {
  meal: LoggedMeal;
  removal: ReturnType<typeof useRemoveMeal>;
  showDialog: (content: DialogContent) => void;
}) {
  const { id, name, day } = meal;
  // The database checks the week in the meal's own timezone.
  const today = useToday(meal.timezone);
  const completedDays = useCompletedDays(day, day);

  if (!isInWeekToLog(day, today)) {
    return (
      <Text style={styles.readOnly}>
        Older than a week, so it can&apos;t change.
      </Text>
    );
  }

  function remove() {
    // Read before the removal, which unmarks the day. Without that read, the
    // notice says what's true either way.
    const weekday = weekdayName(day);
    const unmarked = completedDays.data?.includes(day)
      ? `${weekday} is no longer completed.`
      : completedDays.isError
        ? `If ${weekday} was completed, it no longer is.`
        : null;
    removal.remove(id, {
      onSuccess: () =>
        showDialog({
          icon: "check",
          title: `${name} removed`,
          message: unmarked
            ? `${unmarked}\nMark it again once it's fully logged.`
            : undefined,
          actions: [{ label: "OK", kind: "confirm" }],
        }),
      onError: (retry) => showDialog(saveFailedDialog("plate", retry)),
    });
  }

  const askToRemove = () =>
    showDialog({
      icon: "plate",
      title: `Remove ${name}?`,
      message: `${longDate(day)}\nIt leaves the day and every total.`,
      actions: [
        {
          label: "Remove",
          kind: "danger",
          onPress: () => ifStillInWeek(remove),
        },
        { label: "Cancel", kind: "cancel" },
      ],
    });

  // The logger takes this screen's place: once Done, going back to a removed
  // meal would be a dead end.
  const logAgain = () =>
    router.replace({
      pathname: "/meal-logger",
      params: { day, replace: id },
    });

  // Midnight may have passed since the screen last looked.
  function ifStillInWeek(act: () => void) {
    if (isInWeekToLog(day, todayNow(meal.timezone))) act();
    else showDialog(outsideWeekDialog(day, name));
  }

  const askToReplace = () =>
    showDialog({
      icon: "mic",
      title: `Replace ${name}?`,
      message: `You log it again, for the same time and place:\n“${replacingLine(meal)}”\n\nThe old one goes once the new one is done.`,
      actions: [
        {
          label: "Log it again",
          kind: "confirm",
          onPress: () => ifStillInWeek(logAgain),
        },
        { label: "Cancel", kind: "cancel" },
      ],
    });

  // The notice needs to know if the day was completed.
  const isDisabled = removal.isPending || completedDays.isPending;
  return (
    <View style={styles.detailsActions}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Replace"
        disabled={removal.isPending}
        onPress={() => ifStillInWeek(askToReplace)}
        style={({ pressed }) => [
          styles.detailsButton,
          (pressed || removal.isPending) && styles.pressed,
        ]}
      >
        <Text style={styles.replaceText}>Replace</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Remove"
        accessibilityState={{ busy: removal.isPending }}
        disabled={isDisabled}
        onPress={() => ifStillInWeek(askToRemove)}
        style={({ pressed }) => [
          styles.detailsButton,
          styles.removeButton,
          (pressed || isDisabled) && styles.pressed,
        ]}
      >
        <Text style={styles.removeText}>Remove</Text>
      </Pressable>
    </View>
  );
}
