// PROTOTYPE, throwaway: the Meal details view as its own stack screen, so it
// gets the header's back button and the system back gesture.
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontSizes } from "@/components/ui/theme";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports -- prototype borrows the real card
import { MealCard } from "@/features/meal-logger/components/meal-result";

import { ask, tell } from "./prototype-dialog";
import {
  dayDate,
  inWindow,
  removeMeal,
  timeLabel,
  toLoggedMeal,
  useStore,
} from "./prototype-store";

export function MealDetailsPrototypeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { meals } = useStore();
  const meal = meals.find((m) => m.id === id);
  if (!meal) return null;
  const date = dayDate(meal.daysAgo);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 24 },
        ]}
      >
        <MealCard meal={toLoggedMeal(meal)} />
        <View style={styles.comment}>
          <Text style={styles.body}>{meal.comment}</Text>
        </View>
        {inWindow(meal.daysAgo) ? (
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Replace"
              style={[styles.button, styles.flex]}
              onPress={() =>
                ask({
                  icon: "mic",
                  title: `Replace ${meal.name}?`,
                  message: `You log it again, for the same time and place:\n“Replacing ${meal.name}, eaten ${date} · ${timeLabel(meal)} · ${meal.place.toLowerCase()} · ${meal.company.toLowerCase()}”\n\nThe old one goes once the new one is done.`,
                  actions: [
                    { label: "Log it again", kind: "primary" },
                    { label: "Cancel", kind: "cancel" },
                  ],
                })
              }
            >
              <Text style={styles.buttonText}>Replace</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove"
              style={[styles.button, styles.flex, styles.danger]}
              onPress={() =>
                ask({
                  title: `Remove ${meal.name}?`,
                  message: `It leaves ${date} and every total.`,
                  actions: [
                    {
                      label: "Remove",
                      kind: "danger",
                      onPress: () => {
                        removeMeal(meal.id);
                        router.back();
                        tell(
                          `${meal.name} removed`,
                          `${date} is no longer completed. Mark it again once it's fully logged.`,
                        );
                      },
                    },
                    { label: "Cancel", kind: "cancel" },
                  ],
                })
              }
            >
              <Text style={[styles.buttonText, { color: colors.error }]}>
                Remove
              </Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.muted}>
            Older than a week, so it can&apos;t change.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 16 },
  body: { fontSize: fontSizes.body, color: colors.text, textAlign: "center" },
  muted: {
    fontSize: fontSizes.small,
    color: colors.muted,
    textAlign: "center",
  },
  comment: { backgroundColor: colors.fill, borderRadius: 14, padding: 14 },
  row: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  button: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  danger: { borderColor: "#f1c4c4" },
  buttonText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.text,
  },
});
