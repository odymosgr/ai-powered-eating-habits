// PROTOTYPE, throwaway: actions every prototype screen shares. They are
// stubs: the app's own dialog and in-memory state.
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";

import { ask, tell } from "./prototype-dialog";
import {
  dayDate,
  fullDate,
  inWindow,
  mealsOf,
  setCompleted,
  totalsOf,
  useStore,
  weekdayName,
} from "./prototype-store";

export const GREEN = "#e3f6e9";

export function openMeal(id: string) {
  router.push({ pathname: "/meal-details-prototype", params: { id } });
}

export function logMealNotice(daysAgo: number) {
  tell(
    "Log a meal",
    daysAgo === 0
      ? "The Meal Logger opens for today."
      : `The Meal Logger opens with:\n“Logging a meal for ${dayDate(daysAgo)}”`,
    "mic",
  );
}

export function useCompletedToggle(daysAgo: number) {
  const { meals, completed } = useStore();
  const isCompleted = completed.has(daysAgo);
  const day = mealsOf(meals, daysAgo);
  const t = totalsOf(day);
  const name = weekdayName(daysAgo);
  const date = fullDate(daysAgo);
  const summary = `${day.length} meals · ≈ ${t.kcal.toLocaleString("en-US")} kcal`;
  const mark = () => {
    setCompleted(daysAgo, true);
    tell(`${name} is completed`, `${date}\nNice work logging the whole day.`);
  };
  const toggle = () => {
    if (!inWindow(daysAgo)) return;
    if (isCompleted) {
      ask({
        icon: "check",
        title: `Unmark ${name}?`,
        message: `${date}\nIt will no longer count as a completed day.`,
        actions: [
          {
            label: "Unmark",
            kind: "primary",
            onPress: () => setCompleted(daysAgo, false),
          },
          { label: "Cancel", kind: "cancel" },
        ],
      });
    } else if (day.length === 0) {
      ask({
        icon: "check",
        title: "Fasting day",
        message: `${date}\nNo meals are logged.\nMark it completed anyway?`,
        actions: [
          { label: "Mark completed", kind: "primary", onPress: mark },
          { label: "Cancel", kind: "cancel" },
        ],
      });
    } else {
      ask({
        icon: "check",
        title: `Mark ${name} completed?`,
        message: `${date}\n${summary}`,
        actions: [
          { label: "Mark completed", kind: "primary", onPress: mark },
          { label: "Cancel", kind: "cancel" },
        ],
      });
    }
  };
  return { isCompleted, toggle };
}

export function DayCommentPlaceholder() {
  return (
    <View style={s.placeholder}>
      <Text style={[s.muted, { textAlign: "center" }]}>
        Your dietitian&apos;s take on your whole day will appear here.
      </Text>
    </View>
  );
}

export const s = StyleSheet.create({
  body: { fontSize: fontSizes.body, color: colors.text },
  muted: { fontSize: fontSizes.small, color: colors.muted },
  placeholder: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
  },
});
