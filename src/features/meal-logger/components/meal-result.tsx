import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";

import type { LoggedMeal } from "@/lib/data/meal-log";
import { mealTotals } from "@/shared/meal-nutrition";

import { useLoggedMeal } from "../api";
import { mealAnswers } from "../answers";
import { RESULT_GAP, styles } from "../styles";
import { Confetti } from "./confetti";

const FADE_MS = 350;
const COMMENT_ALONE_MS = 1000;
const DROP_MS = 650;
// The card grows from halfway through the drop, landing just after the comment.
const GROW_DELAY_MS = DROP_MS * 0.5;
const GROW_MS = DROP_MS * 0.65;

// The meal after Done, fading in where the thread was. The dietitian's comment
// pops in under confetti where the card will be, holds, then drops below it as
// the card grows from a dot (spec #10, UI).
export function MealResult({
  mealEventId,
  onLogAnother,
}: {
  mealEventId: string;
  onLogAnother: () => void;
}) {
  // Done fetched the meal before it settled, so it's already here.
  const { data: meal } = useLoggedMeal(mealEventId);
  // The comment starts where the card's top will be, so it waits for its size.
  const [cardHeight, setCardHeight] = useState(0);
  const [opacity] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(0));
  const [drop] = useState(() => new Animated.Value(0));
  const [grow] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const fadeIn = Animated.timing(opacity, {
      toValue: 1,
      duration: FADE_MS,
      useNativeDriver: true,
    });
    fadeIn.start();
    return () => fadeIn.stop();
  }, [opacity]);

  useEffect(() => {
    if (cardHeight === 0) return;
    const reveal = Animated.sequence([
      Animated.spring(pop, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.delay(COMMENT_ALONE_MS),
      Animated.parallel([
        Animated.timing(drop, {
          toValue: 1,
          duration: DROP_MS,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(GROW_DELAY_MS),
          Animated.timing(grow, {
            toValue: 1,
            duration: GROW_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);
    reveal.start();
    return () => reveal.stop();
  }, [cardHeight, pop, drop, grow]);

  return (
    <Animated.View style={[styles.result, { opacity }]}>
      <ScrollView contentContainerStyle={styles.resultContent}>
        {meal ? (
          <>
            <Animated.View
              onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}
              style={{
                opacity: grow.interpolate({
                  inputRange: [0, 0.15, 1],
                  outputRange: [0, 1, 1],
                }),
                transform: [
                  {
                    scale: grow.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.02, 1],
                    }),
                  },
                ],
              }}
            >
              <MealCard meal={meal} />
            </Animated.View>
            <Animated.View
              style={[
                styles.comment,
                {
                  opacity: pop.interpolate({
                    inputRange: [0, 0.4, 1],
                    outputRange: [0, 1, 1],
                  }),
                  transform: [
                    {
                      translateY: drop.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-(cardHeight + RESULT_GAP), 0],
                      }),
                    },
                    {
                      scale: pop.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.6, 1],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Text style={styles.commentText}>{meal.comment}</Text>
            </Animated.View>
          </>
        ) : null}
      </ScrollView>
      {cardHeight > 0 ? <Confetti /> : null}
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
      chips: [
        // A place or company answer replaces the guess about it.
        ...meal.context
          .filter(
            (chip) => !answers.some((answer) => answer.sets === chip.kind),
          )
          .map((chip) => chip.label),
        ...answersFor(null),
      ],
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
