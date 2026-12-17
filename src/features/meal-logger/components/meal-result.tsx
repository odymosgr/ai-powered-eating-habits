import { useEffect, useState } from "react";
import { Animated, Pressable, ScrollView, Text, View } from "react-native";

import type { LoggedMeal } from "@/lib/data/meal-log";
import { mealTotals } from "@/shared/meal-nutrition";

import { useLoggedMeal } from "../api";
import { answerLabel } from "../answer-labels";
import { styles } from "../styles";

const FADE_MS = 350;

// The meal after Done, fading in where the thread was (spec #10, UI).
export function MealResult({
  mealEventId,
  onLogAnother,
}: {
  mealEventId: string;
  onLogAnother: () => void;
}) {
  // Done fetched the meal before it settled, so it's already here.
  const { data: meal } = useLoggedMeal(mealEventId);
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: FADE_MS,
      useNativeDriver: true,
    });
    fade.start();
    return () => fade.stop();
  }, [opacity]);

  return (
    <Animated.View style={[styles.result, { opacity }]}>
      <ScrollView contentContainerStyle={styles.resultContent}>
        {meal ? <MealCard meal={meal} /> : null}
      </ScrollView>
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Log another meal"
          onPress={onLogAnother}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryButtonText}>Log another meal</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

function MealCard({ meal }: { meal: LoggedMeal }) {
  const totals = mealTotals(meal.items);
  const answers = answersOf(meal);
  // An extra's answers join its main item's.
  const sectionOf = (itemKey: string | null) =>
    meal.items.find((item) => item.key === itemKey)?.parentKey ?? itemKey;
  const answersFor = (sectionKey: string | null) =>
    answers
      .filter((answer) => sectionOf(answer.itemKey) === sectionKey)
      .map((answer) => answer.label);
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
    { key: "Context", chips: [...meal.context, ...answersFor(null)] },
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
          style={[styles.section, styles.chips]}
        >
          {chips.map((chip, i) => (
            <View key={i} style={styles.chip}>
              <Text style={styles.chipText}>{chip}</Text>
            </View>
          ))}
        </View>
      ))}
      <View style={[styles.section, styles.totals]}>
        <Text style={styles.kcal}>≈ {Math.round(totals.kcal)} kcal</Text>
        <Text style={styles.body}>
          Protein {Math.round(totals.proteinG)} g · Carbs{" "}
          {Math.round(totals.carbsG)} g · Fat {Math.round(totals.fatG)} g
        </Text>
        <Text style={styles.small}>Rough estimate</Text>
      </View>
    </View>
  );
}

// The answers that count, in the order asked: the latest reply per question
// wins, a skip leaves it off, and an answer the parse didn't offer is ignored,
// as Done does (supabase/migrations/20261217160000_finish_log_thread_applies_answers.sql).
function answersOf(meal: LoggedMeal) {
  return meal.questions.flatMap((question) => {
    const value = meal.replies.findLast(
      (reply) => reply.targetKey === question.key,
    )?.value;
    if (!value || !question.answers.includes(value)) return [];
    const label =
      question.sets === "quantity"
        ? `× ${value}`
        : answerLabel(question.sets, value);
    return [{ itemKey: question.itemKey, label }];
  });
}
