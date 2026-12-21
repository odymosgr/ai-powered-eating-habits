// PROTOTYPE, throwaway: Weekly Meals, round 2 (W1 won), on
// /weekly-meals-prototype?week=N. The app is locked to portrait, so the screen
// is drawn rotated: turn the phone sideways. The real one locks to landscape.
// One scroll for the whole week; "Align times" puts every day on one time grid.
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontSizes } from "@/components/ui/theme";

import { Icon } from "./prototype-icons";
import { GREEN, openMeal } from "./prototype-shared";
import {
  clock,
  dateOf,
  type FakeMeal,
  macros,
  mealsOf,
  timeLabel,
  totalsOf,
  useStore,
} from "./prototype-store";

// Weeks back the arrows reach.
const OLDEST_WEEK = 2;
const TIME_COL = 44;
const PX_PER_MIN = 0.5;
const BLOCK_H = 40;
const GRID_TOP = 12;

type Day = { daysAgo: number; future: boolean };

function weekDays(weeksAgo: number): Day[] {
  // Monday is 0.
  const todayIdx = (new Date().getDay() + 6) % 7;
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const daysAgo = todayIdx - i + 7 * weeksAgo;
    return { daysAgo, future: daysAgo < 0 };
  });
}

export function WeeklyMealsPrototypeScreen() {
  const { week = "0" } = useLocalSearchParams<{ week?: string }>();
  const weeksAgo = Number(week);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { meals, completed } = useStore();
  const [aligned, setAligned] = useState(false);
  const days = weekDays(weeksAgo);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  const week_ = days.flatMap((d) => mealsOf(meals, d.daysAgo));
  const mins = week_.map((m) => m.minute);
  const start = mins.length
    ? Math.max(0, Math.floor(Math.min(...mins) / 120) * 120 - 120)
    : 6 * 60;
  const end = mins.length
    ? Math.min(24 * 60, Math.floor(Math.max(...mins) / 120) * 120 + 240)
    : 22 * 60;
  const gridH = (end - start) * PX_PER_MIN;
  const lines: number[] = [];
  for (let b = start; b <= end; b += 120) lines.push(b);
  // Room above the first line, so its hour label isn't cut.
  const y = (minute: number) => GRID_TOP + (minute - start) * PX_PER_MIN;

  const columnStyle = (day: Day) => [
    styles.column,
    completed.has(day.daysAgo) && { backgroundColor: GREEN },
    day.future && styles.future,
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.text }}>
      <View
        style={{
          position: "absolute",
          width: height,
          height: width,
          left: (width - height) / 2,
          top: (height - width) / 2,
          transform: [{ rotate: "90deg" }],
          backgroundColor: colors.background,
          // Rotated clockwise: the phone's top edge is this view's left.
          paddingLeft: insets.top,
          paddingRight: insets.bottom,
          paddingTop: Math.max(insets.right, 8),
          paddingBottom: insets.left,
        }}
      >
        <View style={styles.top}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to the Meal Room"
            onPress={() => router.back()}
            style={styles.pill}
          >
            <Icon name="back" size={20} />
            <Text style={styles.weekTitle}>Back</Text>
          </Pressable>
          <View style={styles.weekNav}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous week"
              disabled={weeksAgo >= OLDEST_WEEK}
              onPress={() => router.setParams({ week: String(weeksAgo + 1) })}
              style={styles.round}
            >
              <Icon
                name="left"
                color={weeksAgo >= OLDEST_WEEK ? colors.border : colors.text}
              />
            </Pressable>
            <Text style={styles.weekTitle}>
              {fmt(dateOf(days[0].daysAgo))} – {fmt(dateOf(days[6].daysAgo))}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next week"
              disabled={weeksAgo === 0}
              onPress={() => router.setParams({ week: String(weeksAgo - 1) })}
              style={styles.round}
            >
              <Icon
                name="right"
                color={weeksAgo === 0 ? colors.border : colors.text}
              />
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel="Timegrid"
            accessibilityState={{ checked: aligned }}
            onPress={() => setAligned(!aligned)}
            style={styles.pill}
          >
            <Text style={styles.weekTitle}>Timegrid</Text>
            <Switch
              accessibilityLabel="Timegrid"
              value={aligned}
              onValueChange={setAligned}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={colors.background}
            />
          </Pressable>
        </View>

        <View style={[styles.row, { paddingLeft: aligned ? TIME_COL + 6 : 6 }]}>
          {days.map((day) => (
            <DayHeader
              key={day.daysAgo}
              day={day}
              meals={mealsOf(meals, day.daysAgo)}
            />
          ))}
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 16 }}>
          <View style={[styles.row, { paddingLeft: aligned ? 0 : 6 }]}>
            {aligned ? (
              <View
                style={{
                  width: TIME_COL + 6,
                  height: GRID_TOP + gridH + BLOCK_H,
                }}
              >
                {lines.map((b) => (
                  <Text key={b} style={[styles.hour, { top: y(b) - 7 }]}>
                    {clock(b)}
                  </Text>
                ))}
              </View>
            ) : null}
            {days.map((day) => {
              const dayMeals = mealsOf(meals, day.daysAgo);
              if (!aligned)
                return (
                  <View
                    key={day.daysAgo}
                    style={[columnStyle(day), styles.stack]}
                  >
                    {dayMeals.map((m) => (
                      <Block key={m.id} meal={m} />
                    ))}
                  </View>
                );
              let bottom = -Infinity;
              return (
                <View
                  key={day.daysAgo}
                  style={[
                    columnStyle(day),
                    { height: GRID_TOP + gridH + BLOCK_H },
                  ]}
                >
                  {/* Over the day's colour, under its meals. */}
                  {lines.map((b) => (
                    <View key={b} style={[styles.gridLine, { top: y(b) }]} />
                  ))}
                  {dayMeals.map((m) => {
                    const top = Math.max(
                      y(m.minute) - BLOCK_H / 2,
                      bottom + 2,
                      0,
                    );
                    bottom = top + BLOCK_H;
                    return (
                      <View key={m.id} style={[styles.placed, { top }]}>
                        <Block meal={m} compact />
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

function DayHeader({ day, meals }: { day: Day; meals: FakeMeal[] }) {
  const { completed } = useStore();
  const t = totalsOf(meals);
  const date = dateOf(day.daysAgo);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${date.toDateString()} in the Meal Room`}
      disabled={day.future}
      onPress={() =>
        router.push({
          pathname: "/meal-room-prototype",
          params: { day: String(day.daysAgo) },
        })
      }
      style={[
        styles.header,
        completed.has(day.daysAgo) && { backgroundColor: GREEN },
        day.future && styles.future,
      ]}
    >
      <Text
        style={[styles.dayName, day.daysAgo === 0 && { color: colors.primary }]}
      >
        {date.toLocaleDateString("en-US", { weekday: "short" })}{" "}
        {date.getDate()}
      </Text>
      {day.future ? null : (
        <>
          <Text style={styles.small}>
            {meals.length} meals · ≈ {t.kcal.toLocaleString("en-US")}
          </Text>
          <Text style={styles.small}>{macros(t)}</Text>
        </>
      )}
    </Pressable>
  );
}

function Block({ meal, compact }: { meal: FakeMeal; compact?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={meal.name}
      onPress={() => openMeal(meal.id)}
      style={[styles.block, compact && { height: BLOCK_H }]}
    >
      <Text numberOfLines={compact ? 1 : undefined} style={styles.name}>
        {meal.name}
      </Text>
      <Text numberOfLines={1} style={styles.time}>
        {timeLabel(meal)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingBottom: 6,
  },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.aiBubble,
  },
  weekNav: { flexDirection: "row", alignItems: "center", gap: 14 },
  weekTitle: {
    fontSize: fontSizes.button,
    fontWeight: "700",
    color: colors.text,
  },
  // Back and Timegrid: the same rounded, fully tappable shape as the arrows.
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 12,
    backgroundColor: colors.aiBubble,
  },
  row: { flexDirection: "row", gap: 4, paddingRight: 6 },
  header: {
    flex: 1,
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.canvas,
    marginBottom: 4,
  },
  column: { flex: 1, borderRadius: 8, backgroundColor: colors.canvas },
  stack: { gap: 5, padding: 4 },
  future: { backgroundColor: "#eeeeee", opacity: 0.6 },
  dayName: { fontSize: fontSizes.body, fontWeight: "700", color: colors.text },
  small: { fontSize: 11, color: colors.muted },
  block: {
    backgroundColor: colors.background,
    borderRadius: 6,
    padding: 5,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
  },
  placed: { position: "absolute", left: 3, right: 3 },
  name: { fontSize: 13, color: colors.text, fontWeight: "600" },
  time: { fontSize: 11, color: colors.primary, fontWeight: "600" },
  hour: { position: "absolute", left: 4, fontSize: 11, color: colors.muted },
  gridLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderTopColor: "#d6d6d6",
  },
});
