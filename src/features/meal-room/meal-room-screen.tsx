import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/ui/icon";
import { colors } from "@/components/ui/theme";
import type { DayMeal, UnfinishedMeal } from "@/lib/data/meal-room";
import { dayFromParam, oldestDay, useToday } from "@/lib/days";
import { useSignUpDay } from "@/lib/queries";
import { mealTotals } from "@/shared/meal-nutrition";

import { useDayMeals, useUnfinishedMeal } from "./api";
import { clockIn } from "./clock-in";
import { BodyweightPill } from "./components/bodyweight-pill";
import { DayNav } from "./components/day-nav";
import { Timeline, type TimelineEntry } from "./components/timeline";
import { kcalLabel, macrosLabel } from "./format";
import { styles } from "./styles";

export function MealRoomScreen() {
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const today = useToday();
  const signUp = useSignUpDay();
  const oldest = oldestDay(signUp.data ?? today);
  const day = dayFromParam(dayParam, oldest, today);
  const meals = useDayMeals(day);
  const unfinished = useUnfinishedMeal();
  const insets = useSafeAreaInsets();

  // The sign-up day says how far back the days go.
  if (signUp.isPending) {
    return (
      <View style={styles.screen}>
        <Text style={styles.empty}>Loading…</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <DayNav day={day} oldest={oldest} today={today} />
        <View style={styles.pills}>
          <BodyweightPill day={day} />
        </View>
        {/* The unfinished meal is null when there is none. Data already on
            screen stays when a refetch fails. */}
        {meals.data && unfinished.data !== undefined ? (
          <DayMeals
            // The timeline measures its cards, so each day starts afresh.
            key={day}
            entries={entriesOf(day, meals.data, unfinished.data)}
          />
        ) : meals.isError || unfinished.isError ? (
          <Text style={styles.error}>Couldn&apos;t load your meals.</Text>
        ) : (
          <Text style={styles.empty}>Loading…</Text>
        )}
        <View style={styles.actions}>
          {day === today ? <LogButton /> : null}
          <View style={styles.placeholder}>
            <Text style={styles.placeholderText}>
              Your dietitian&apos;s take on your whole day will appear here.
            </Text>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: 14 + insets.bottom }]}>
        {meals.data ? <DayTotals meals={meals.data} /> : null}
      </View>
    </View>
  );
}

// The day's meals, and the unfinished one if it was started that day, in time
// order. Meals at the same minute keep the order they were logged in.
function entriesOf(
  day: string,
  meals: DayMeal[],
  unfinished: UnfinishedMeal | null,
): TimelineEntry[] {
  const entries: TimelineEntry[] = meals.map((meal) => ({
    minute: meal.minute,
    meal,
  }));
  if (unfinished) {
    const started = clockIn(
      new Date(unfinished.startedAt),
      unfinished.timezone,
    );
    if (started.day === day) {
      entries.push({ minute: started.minute, meal: "unfinished" });
    }
  }
  return entries.sort((a, b) => a.minute - b.minute);
}

function DayMeals({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) {
    return <Text style={styles.empty}>No meals logged for this day.</Text>;
  }
  return <Timeline entries={entries} />;
}

function LogButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Log a meal"
      onPress={() => router.push("/meal-logger")}
      style={({ pressed }) => [styles.logButton, pressed && styles.pressed]}
    >
      <Icon name="mic" color={colors.onPrimary} />
      <Text style={styles.logText}>Log a meal</Text>
    </Pressable>
  );
}

function DayTotals({ meals }: { meals: DayMeal[] }) {
  const totals = mealTotals(meals.flatMap((meal) => meal.items));
  return (
    <>
      <Text style={styles.totalKcal}>{kcalLabel(totals)}</Text>
      <Text style={styles.small}>{macrosLabel(totals)}</Text>
    </>
  );
}
