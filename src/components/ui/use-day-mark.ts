import type { DayMeal } from "@/lib/data/meal-room";
import { isInWeekToLog, monthDay, weekdayName } from "@/lib/days";
import { useMarkDay } from "@/lib/meal-queries";
import { mealTotals } from "@/shared/meal-nutrition";

import type { DialogContent } from "./dialog";
import { kcalLabel, mealCountLabel } from "./meal-labels";
import { saveFailedDialog } from "./save-failed-dialog";

// Marks a day completed, or unmarks it, through the screen's dialog. Only once
// the day's meals and state are read: right after a log, the ones on screen
// are old.
export function useDayMark({
  day,
  today,
  meals,
  isCompleted,
  isRefreshing,
  showDialog,
}: {
  day: string;
  today: string;
  // Undefined while they load, as is isCompleted.
  meals: DayMeal[] | undefined;
  isCompleted: boolean | undefined;
  isRefreshing: boolean;
  showDialog: (content: DialogContent) => void;
}) {
  const { mark, isPending } = useMarkDay();
  const canMark = isInWeekToLog(day, today);
  // Read-only days have nothing to wait for.
  const isBusy = canMark && (isRefreshing || isPending);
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
      onError: (retry) => showDialog(saveFailedDialog("check", retry)),
    });
  }

  function askToConfirm() {
    if (!meals) return;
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
    const isFasting = meals.length === 0;
    const kcal = kcalLabel(mealTotals(meals.flatMap((meal) => meal.items)));
    showDialog({
      icon: "check",
      title: isFasting ? "Fasting day" : `Mark ${name} completed?`,
      message: isFasting
        ? `${date}\nNo meals are logged.\nMark it completed anyway?`
        : `${date}\n${mealCountLabel(meals.length)} · ${kcal}`,
      actions: [
        { label: "Mark completed", kind: "confirm", onPress: () => save(true) },
        { label: "Cancel", kind: "cancel" },
      ],
    });
  }

  return {
    canMark,
    isBusy,
    isDisabled: !canMark || !meals || isCompleted === undefined || isBusy,
    askToConfirm,
  };
}
