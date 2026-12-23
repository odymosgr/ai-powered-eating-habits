import { Pressable, Text, View } from "react-native";

import type { DialogContent } from "@/components/ui/dialog";
import { saveFailedDialog } from "@/components/ui/save-failed-dialog";
import type { LoggedMeal } from "@/lib/data/meal-log";
import { isInWeekToLog, longDate, useToday, weekdayName } from "@/lib/days";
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
    // Read before the removal, which unmarks the day.
    const wasCompleted = completedDays.data?.includes(day);
    removal.remove(id, {
      onSuccess: () =>
        showDialog({
          icon: "check",
          title: `${name} removed`,
          message: wasCompleted
            ? `${weekdayName(day)} is no longer completed.\nMark it again once it's fully logged.`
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
        { label: "Remove", kind: "danger", onPress: remove },
        { label: "Cancel", kind: "cancel" },
      ],
    });

  // The notice needs to know if the day was completed.
  const isDisabled = removal.isPending || completedDays.isPending;
  return (
    <View style={styles.detailsActions}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Remove"
        accessibilityState={{ busy: removal.isPending }}
        disabled={isDisabled}
        onPress={askToRemove}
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
