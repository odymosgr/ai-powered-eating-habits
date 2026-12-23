import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { Dialog, type DialogContent } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { outsideWeekDialog } from "@/components/ui/outside-week";
import { colors } from "@/components/ui/theme";
import type { DayMeal, UnfinishedMeal } from "@/lib/data/meal-room";
import {
  dayFromParam,
  isInWeekToLog,
  oldestDay,
  todayNow,
  useToday,
} from "@/lib/days";
import { useCompletedDays, useDayMeals } from "@/lib/meal-queries";
import { useSignUpDay } from "@/lib/queries";

import { useUnfinishedMeal } from "./api";
import { clockIn } from "./clock-in";
import { BodyweightPill } from "./components/bodyweight-pill";
import { DayBar } from "./components/day-bar";
import { DayNav } from "./components/day-nav";
import { Timeline, type TimelineEntry } from "./components/timeline";
import { WeekPill } from "./components/week-pill";
import { styles } from "./styles";

export function MealRoomScreen() {
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const today = useToday();
  const signUp = useSignUpDay();
  const oldest = oldestDay(signUp.data ?? today);
  const day = dayFromParam(dayParam, oldest, today);
  const meals = useDayMeals(day);
  const unfinished = useUnfinishedMeal();
  const completedDays = useCompletedDays(day, day);
  const isCompleted = completedDays.data?.includes(day);
  const [dialog, setDialog] = useState<DialogContent | null>(null);

  // The sign-up day says how far back the days go.
  if (signUp.isPending) {
    return (
      <View style={styles.screen}>
        <Text style={styles.empty}>Loading…</Text>
      </View>
    );
  }

  return (
    <View
      testID="day"
      style={[styles.screen, isCompleted && styles.completedScreen]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <DayNav day={day} oldest={oldest} today={today} />
        <View style={styles.pills}>
          <BodyweightPill day={day} />
          <WeekPill />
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
          {isInWeekToLog(day, today) ? (
            <LogButton day={day} showDialog={setDialog} />
          ) : null}
          <View style={styles.placeholder}>
            <Text style={styles.placeholderText}>
              Your dietitian&apos;s take on your whole day will appear here.
            </Text>
          </View>
        </View>
      </ScrollView>
      <DayBar
        day={day}
        today={today}
        meals={meals.data}
        isCompleted={isCompleted}
        isRefreshing={meals.isFetching || completedDays.isFetching}
        couldNotLoadCompleted={completedDays.isError}
        showDialog={setDialog}
      />
      <Dialog content={dialog} onClose={() => setDialog(null)} />
    </View>
  );
}

// The day's meals, and the unfinished one on its pinned day, else the day it
// was started, in time order. One that replaces a meal sits at that meal's
// time. Meals at the same minute keep the order they were logged in.
function entriesOf(
  day: string,
  meals: DayMeal[],
  unfinished: UnfinishedMeal | null,
): TimelineEntry[] {
  const entries: TimelineEntry[] = meals.map((meal) => ({
    minute: meal.minute,
    partOfDay: meal.partOfDay,
    meal,
  }));
  if (unfinished) {
    const { startedAt, timezone, pinnedDay, replaced } = unfinished;
    const at = clockIn(new Date(replaced?.eatenAt ?? startedAt), timezone);
    if ((pinnedDay ?? at.day) === day) {
      entries.push({
        minute: at.minute,
        partOfDay: replaced?.partOfDay ?? null,
        meal: "unfinished",
      });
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

// Logs for the day on screen, whatever the words say (plan §3.3).
function LogButton({
  day,
  showDialog,
}: {
  day: string;
  showDialog: (content: DialogContent) => void;
}) {
  // Midnight may have passed since the screen last looked.
  function log() {
    if (isInWeekToLog(day, todayNow()))
      router.push({ pathname: "/meal-logger", params: { day } });
    else showDialog(outsideWeekDialog(day));
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Log a meal"
      onPress={log}
      style={({ pressed }) => [styles.logButton, pressed && styles.pressed]}
    >
      <Icon name="mic" color={colors.onPrimary} />
      <Text style={styles.logText}>Log a meal</Text>
    </Pressable>
  );
}
