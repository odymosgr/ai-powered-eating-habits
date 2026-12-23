import { StyleSheet, Text, View } from "react-native";

import type { LoggedMeal } from "@/lib/data/meal-log";
import { mealTotals } from "@/shared/meal-nutrition";

import { chipStyles } from "./chip-styles";
import { mealAnswers, mealContext } from "./meal-answers";
import { colors, fontSizes } from "./theme";

// A logged meal: its items with their extras and answers, its context, and its
// nutrition (spec #10, UI).
export function MealCard({ meal }: { meal: LoggedMeal }) {
  const totals = mealTotals(meal.items);
  const answers = mealAnswers(meal);
  // An extra's answers join its main item's.
  const sectionOf = (itemKey: string | null) =>
    meal.items.find((item) => item.key === itemKey)?.parentKey ?? itemKey;
  const answersFor = (sectionKey: string | null) =>
    answers
      .filter((answer) => sectionOf(answer.itemKey) === sectionKey)
      .map((answer) => answer.chip);
  // One section per main item, its extras and answers beside it, then the
  // context with its answers.
  const sections = [
    ...meal.items
      .filter((item) => item.parentKey === null)
      .map((main) => ({
        key: main.key,
        chips: [
          main.label,
          ...meal.items
            .filter((item) => item.parentKey === main.key)
            .map((extra) => extra.label),
          ...answersFor(main.key),
        ],
      })),
    // Item keys are slugs, so this one can't clash.
    {
      key: "Context",
      chips: [...mealContext(meal, answers), ...answersFor(null)],
    },
  ];

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.mealName}>
        {meal.name}
      </Text>
      {sections.map(({ key, chips }) => (
        <View
          key={key}
          accessible
          accessibilityLabel={chips.join(", ")}
          style={[styles.section, chipStyles.chips]}
        >
          {chips.map((chip, i) => (
            <View key={i} style={chipStyles.chip}>
              <Text style={chipStyles.chipText}>{chip}</Text>
            </View>
          ))}
        </View>
      ))}
      <View style={[styles.section, styles.totals]}>
        <Text style={styles.kcal}>
          ≈ {Math.round(totals.kcal).toLocaleString("en-US")} kcal
        </Text>
        <Text style={styles.body}>
          Protein {Math.round(totals.proteinG)} g · Carbs{" "}
          {Math.round(totals.carbsG)} g · Fat {Math.round(totals.fatG)} g
        </Text>
        <Text style={styles.small}>Rough estimate</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  small: { fontSize: fontSizes.small, color: colors.muted },
  body: { fontSize: fontSizes.body, color: colors.text },
  card: {
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.background,
    paddingHorizontal: 18,
  },
  // The meal's name, at the calories' size.
  mealName: {
    paddingVertical: 18,
    textAlign: "center",
    fontSize: fontSizes.display,
    fontWeight: "700",
    color: colors.text,
  },
  section: {
    paddingVertical: 14,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  totals: { alignItems: "center", gap: 4 },
  kcal: {
    fontSize: fontSizes.display,
    fontWeight: "700",
    color: colors.text,
  },
});
