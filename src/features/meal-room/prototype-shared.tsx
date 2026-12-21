// PROTOTYPE, throwaway: pieces every Meal Room variant shares, so variants differ
// only in layout. Actions are stubs: alerts and in-memory state.
import { router } from "expo-router";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- prototype borrows the real card
import { MealCard } from "@/features/meal-logger/components/meal-result";

import {
  dayDate,
  type FakeMeal,
  inWindow,
  mealsOf,
  removeMeal,
  setCompleted,
  timeLabel,
  toLoggedMeal,
  totalsOf,
  useStore,
} from "./prototype-store";

export const GREEN = "#e3f6e9";

export function MealDetails({
  meal,
  onClose,
}: {
  meal: FakeMeal | null;
  onClose: () => void;
}) {
  if (!meal) return null;
  const editable = inWindow(meal.daysAgo);
  return (
    <Modal animationType="slide" onRequestClose={onClose}>
      <ScrollView contentContainerStyle={s.details}>
        <Pressable onPress={onClose} style={s.back}>
          <Text style={s.link}>‹ Back</Text>
        </Pressable>
        <Text style={s.muted}>Meal details view</Text>
        <MealCard meal={toLoggedMeal(meal)} />
        <View style={s.comment}>
          <Text style={s.body}>{meal.comment}</Text>
        </View>
        {editable ? (
          <View style={s.row}>
            <Pressable
              style={[s.button, s.flex]}
              onPress={() =>
                Alert.alert(
                  "Replace this meal?",
                  `The Meal Logger opens with:\n\n“Replacing ${meal.name}, eaten ${dayDate(meal.daysAgo)} · ${timeLabel(meal)} · ${meal.place.toLowerCase()} · ${meal.company.toLowerCase()}”\n\nThe old meal goes when the new one is Done.`,
                  [{ text: "Cancel" }, { text: "Replace" }],
                )
              }
            >
              <Text style={s.buttonText}>Replace</Text>
            </Pressable>
            <Pressable
              style={[s.button, s.flex, s.danger]}
              onPress={() =>
                Alert.alert(
                  `Remove ${meal.name}?`,
                  "It leaves the day and every total. The day is no longer completed.",
                  [
                    { text: "Cancel" },
                    {
                      text: "Remove",
                      style: "destructive",
                      onPress: () => {
                        removeMeal(meal.id);
                        onClose();
                      },
                    },
                  ],
                )
              }
            >
              <Text style={[s.buttonText, { color: colors.error }]}>
                Remove
              </Text>
            </Pressable>
          </View>
        ) : (
          <Text style={s.muted}>Older than a week: read-only.</Text>
        )}
      </ScrollView>
    </Modal>
  );
}

export function logMealAlert(daysAgo: number) {
  Alert.alert(
    "Log a meal",
    daysAgo === 0
      ? "The Meal Logger opens as today: “Today · new meal”."
      : `The Meal Logger opens with:\n\n“Logging a meal for ${dayDate(daysAgo)}”`,
  );
}

export function useCompletedToggle(daysAgo: number) {
  const { meals, completed } = useStore();
  const isCompleted = completed.has(daysAgo);
  const day = mealsOf(meals, daysAgo);
  const t = totalsOf(day);
  const toggle = () => {
    if (!inWindow(daysAgo)) return;
    if (isCompleted) {
      Alert.alert(`Unmark ${dayDate(daysAgo)}?`, "It's no longer completed.", [
        { text: "Cancel" },
        { text: "Unmark", onPress: () => setCompleted(daysAgo, false) },
      ]);
    } else if (day.length === 0) {
      Alert.alert(
        "Fasting day",
        `No meals logged for ${dayDate(daysAgo)}. Mark it completed anyway?`,
        [
          { text: "Cancel" },
          {
            text: "Mark completed",
            onPress: () => setCompleted(daysAgo, true),
          },
        ],
      );
    } else {
      Alert.alert(
        `Mark ${dayDate(daysAgo)} completed?`,
        `${day.length} meals · ${t.kcal.toLocaleString("en-US")} kcal`,
        [
          { text: "Cancel" },
          {
            text: "Mark completed",
            onPress: () => setCompleted(daysAgo, true),
          },
        ],
      );
    }
  };
  return { isCompleted, toggle };
}

export function CompletedButton({ daysAgo }: { daysAgo: number }) {
  const { isCompleted, toggle } = useCompletedToggle(daysAgo);
  if (!inWindow(daysAgo))
    return (
      <Text style={[s.muted, { textAlign: "center" }]}>
        {isCompleted ? "✓ Completed" : "Not completed"} · read-only
      </Text>
    );
  return (
    <Pressable
      onPress={toggle}
      style={[s.button, isCompleted && { backgroundColor: colors.success }]}
    >
      <Text style={[s.buttonText, isCompleted && { color: "#fff" }]}>
        {isCompleted ? "✓ Day completed" : "Mark day completed"}
      </Text>
    </Pressable>
  );
}

export function DayCommentPlaceholder() {
  return (
    <View style={s.placeholder}>
      <Text style={s.muted}>
        🍏 Your dietitian&apos;s take on your whole day will appear here.
      </Text>
    </View>
  );
}

export function LogMealButton({ daysAgo }: { daysAgo: number }) {
  if (!inWindow(daysAgo)) return null;
  return (
    <Pressable
      onPress={() => logMealAlert(daysAgo)}
      style={[s.button, { backgroundColor: colors.primary }]}
    >
      <Text style={[s.buttonText, { color: "#fff" }]}>+ Log a meal</Text>
    </Pressable>
  );
}

export function openWeeklyMeals() {
  router.push("/weekly-meals-prototype");
}

export function openWeightRoom() {
  router.push("/weight-room");
}

export const s = StyleSheet.create({
  details: { padding: 20, gap: 16, paddingBottom: 60 },
  back: { paddingVertical: 6 },
  link: { color: colors.primary, fontSize: fontSizes.button },
  body: { fontSize: fontSizes.body, color: colors.text },
  muted: { fontSize: fontSizes.small, color: colors.muted },
  comment: {
    backgroundColor: colors.fill,
    borderRadius: 14,
    padding: 14,
  },
  row: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  button: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: colors.background,
  },
  danger: { borderColor: "#f1c4c4" },
  buttonText: {
    fontSize: fontSizes.button,
    color: colors.text,
    fontWeight: "600",
  },
  placeholder: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
  },
});
