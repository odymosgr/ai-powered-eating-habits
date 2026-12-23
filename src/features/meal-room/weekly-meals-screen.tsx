import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { dayFromParam, oldestDay, useToday, weekOf } from "@/lib/days";
import { useCompletedDays, useMeals } from "@/lib/meal-queries";
import { useSignUpDay } from "@/lib/queries";

import { HOUR_COLUMN, WeekColumns } from "./components/week-columns";
import { WeekDayHeader } from "./components/week-day-header";
import { WeekTopBar } from "./components/week-top-bar";
import { lockToLandscape } from "./orientation";
import { styles } from "./styles";
import { useTimegrid } from "./timegrid";

export type WeekDay = {
  day: string;
  state: "future" | "completed" | "open";
};

// A week's meals, one column per day, in landscape.
export function WeeklyMealsScreen() {
  useFocusEffect(lockToLandscape);
  const { week: weekParam } = useLocalSearchParams<{ week?: string }>();
  const today = useToday();
  const signUp = useSignUpDay();
  const oldest = oldestDay(signUp.data ?? today);
  const week = weekOf(dayFromParam(weekParam, oldest, today));
  const meals = useMeals(week[0], week[6]);
  const completedDays = useCompletedDays(week[0], week[6]);
  const timegrid = useTimegrid();
  const insets = useSafeAreaInsets();

  const days = week.map((day): WeekDay => ({
    day,
    state:
      day > today
        ? "future"
        : completedDays.data?.includes(day)
          ? "completed"
          : "open",
  }));
  // They come in logging order. Meals at the same minute keep it.
  const mealsByDay =
    meals.data &&
    week.map((day) =>
      meals.data
        .filter((meal) => meal.day === day)
        .sort((a, b) => a.minute - b.minute),
    );

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(insets.top, 8),
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {/* The sign-up day says how far back the weeks go. */}
      {signUp.isPending ? (
        <Text style={styles.empty}>Loading…</Text>
      ) : (
        <>
          <WeekTopBar
            week={week}
            oldest={oldest}
            today={today}
            timegrid={timegrid}
          />
          <View
            style={[
              styles.weekRow,
              timegrid.isOn && { paddingLeft: HOUR_COLUMN },
            ]}
          >
            {days.map((weekDay, i) => (
              <WeekDayHeader
                key={weekDay.day}
                weekDay={weekDay}
                isToday={weekDay.day === today}
                meals={mealsByDay?.[i]}
              />
            ))}
          </View>
          {completedDays.isError ? (
            <Text style={styles.weekError}>
              Couldn&apos;t load which days are completed.
            </Text>
          ) : null}
          <ScrollView contentContainerStyle={styles.weekContent}>
            {mealsByDay ? (
              <WeekColumns
                days={days}
                mealsByDay={mealsByDay}
                hasTimegrid={timegrid.isOn}
              />
            ) : meals.isError ? (
              <Text style={styles.error}>Couldn&apos;t load your meals.</Text>
            ) : (
              <Text style={styles.empty}>Loading…</Text>
            )}
          </ScrollView>
        </>
      )}
    </View>
  );
}
