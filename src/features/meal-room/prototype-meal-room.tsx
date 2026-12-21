// PROTOTYPE, throwaway: the Meal Room, round 2, on /meal-room-prototype?day=N
// (days before today). Built on round 1's C: meals as labels beside a time
// axis with a line every 2 hours, one empty band above and below the meals.
// The axis is only as tall as its labels need, so a short day fits one screen.
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontSizes } from "@/components/ui/theme";

import { Icon } from "./prototype-icons";
import {
  DayCommentPlaceholder,
  GREEN,
  logMealNotice,
  openMeal,
  s as shared,
  useCompletedToggle,
} from "./prototype-shared";
import {
  BODYWEIGHTS,
  clock,
  dayDate,
  dayTitle,
  type FakeMeal,
  inWindow,
  macros,
  mealsOf,
  timeLabel,
  totalsOf,
  UNFINISHED,
  useStore,
} from "./prototype-store";

// The oldest day the arrows reach: the week before sign-up, in the real app.
const OLDEST = 13;
const BAND = 120;
const MIN_BAND_H = 44;
const GAP = 8;
const GUESS_H = 72;

type Entry = { key: string; minute: number; meal?: FakeMeal };

export function MealRoomPrototypeScreen() {
  const { day = "0" } = useLocalSearchParams<{ day?: string }>();
  const daysAgo = Number(day);
  const insets = useSafeAreaInsets();
  const { meals, completed } = useStore();
  const dayMeals = mealsOf(meals, daysAgo);
  const t = totalsOf(dayMeals);
  const { isCompleted, toggle } = useCompletedToggle(daysAgo);
  const entries: Entry[] = [
    ...dayMeals.map((m) => ({ key: m.id, minute: m.minute, meal: m })),
    ...(daysAgo === UNFINISHED.daysAgo
      ? [{ key: "unfinished", minute: UNFINISHED.minute }]
      : []),
  ].sort((a, b) => a.minute - b.minute);

  return (
    <View
      style={[
        styles.screen,
        completed.has(daysAgo) && { backgroundColor: GREEN },
      ]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <DayNav daysAgo={daysAgo} />
        <View style={styles.pills}>
          <Pill
            icon="scale"
            label={
              BODYWEIGHTS[daysAgo]
                ? `${BODYWEIGHTS[daysAgo]!.toFixed(1)} kg`
                : "No weight"
            }
            onPress={() => router.push("/weight-room")}
          />
          <Pill
            icon="calendar"
            label="Week"
            onPress={() => router.push("/weekly-meals-prototype")}
          />
        </View>
        {entries.length === 0 ? (
          <Text style={styles.empty}>No meals logged for this day.</Text>
        ) : (
          <Timeline entries={entries} />
        )}
        <View style={{ gap: 12, marginTop: 16 }}>
          {inWindow(daysAgo) ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Log a meal"
              onPress={() => logMealNotice(daysAgo)}
              style={styles.logButton}
            >
              <Icon name="mic" color={colors.onPrimary} />
              <Text style={styles.logText}>Log a meal</Text>
            </Pressable>
          ) : null}
          <DayCommentPlaceholder />
        </View>
        <View style={{ height: 96 + insets.bottom }} />
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: 14 + insets.bottom }]}>
        <View>
          <Text style={styles.totalKcal}>
            ≈ {t.kcal.toLocaleString("en-US")} kcal
          </Text>
          <Text style={shared.muted}>{macros(t)}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            isCompleted ? "Day completed" : "Mark day completed"
          }
          disabled={!inWindow(daysAgo)}
          onPress={toggle}
          style={[styles.check, isCompleted && styles.checkDone]}
        >
          <Icon
            name="check"
            size={26}
            color={isCompleted ? colors.onPrimary : colors.success}
          />
        </Pressable>
      </View>
    </View>
  );
}

const goDay = (daysAgo: number) =>
  router.setParams({ day: String(Math.max(0, Math.min(OLDEST, daysAgo))) });

function DayNav({ daysAgo }: { daysAgo: number }) {
  const older = daysAgo < OLDEST;
  const newer = daysAgo > 0;
  return (
    <View style={styles.nav}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Previous day"
        disabled={!older}
        onPress={() => goDay(daysAgo + 1)}
        style={styles.navArrow}
      >
        <Icon
          name="left"
          size={28}
          color={older ? colors.text : colors.border}
        />
      </Pressable>
      <View style={{ alignItems: "center" }}>
        <Text style={styles.dayTitle}>{dayTitle(daysAgo)}</Text>
        <Text style={shared.muted}>{dayDate(daysAgo)}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Next day"
        disabled={!newer}
        onPress={() => goDay(daysAgo - 1)}
        style={styles.navArrow}
      >
        <Icon
          name="right"
          size={28}
          color={newer ? colors.text : colors.border}
        />
      </Pressable>
    </View>
  );
}

function Pill({
  icon,
  label,
  onPress,
}: {
  icon: "scale" | "calendar";
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.pill}
    >
      <Icon name={icon} size={18} />
      <Text style={shared.body}>{label}</Text>
    </Pressable>
  );
}

// Text that wraps only at its dots, so no part is ever cut.
function DotLine({ parts, bold }: { parts: string[]; bold?: boolean }) {
  return (
    <View style={styles.dotLine}>
      {parts.map((p, i) => (
        <Text key={i} style={bold ? styles.labelName : styles.labelBody}>
          {p}
          {i < parts.length - 1 ? " · " : ""}
        </Text>
      ))}
    </View>
  );
}

function Timeline({ entries }: { entries: Entry[] }) {
  const [heights, setHeights] = useState<Record<string, number>>({});
  const h = (e: Entry) => heights[e.key] ?? GUESS_H;
  const first = entries[0].minute;
  const last = entries[entries.length - 1].minute;
  const start = Math.max(0, Math.floor(first / BAND) * BAND - BAND);
  const end = Math.min(24 * 60, Math.floor(last / BAND) * BAND + 2 * BAND);
  const natural = entries.reduce((sum, e) => sum + h(e) + GAP, 0);
  const axisH = Math.max(((end - start) / BAND) * MIN_BAND_H, natural);
  const y = (minute: number) => ((minute - start) / (end - start)) * axisH;
  // Each label centres on its dot, then pushes down to clear the one above,
  // then back up from the bottom if it ran off.
  const tops = entries.map((e) => y(e.minute) - h(e) / 2);
  for (let i = 1; i < tops.length; i++)
    tops[i] = Math.max(tops[i], tops[i - 1] + h(entries[i - 1]) + GAP);
  for (let i = tops.length - 1; i >= 0; i--) {
    const max =
      i === tops.length - 1
        ? axisH - h(entries[i])
        : tops[i + 1] - GAP - h(entries[i]);
    tops[i] = Math.max(0, Math.min(tops[i], max));
  }
  const lines = [];
  for (let b = start; b <= end; b += BAND) lines.push(b);

  return (
    <View style={{ height: axisH, marginTop: 12 }}>
      {lines.map((b) => (
        <View key={b} style={[styles.gridLine, { top: y(b) }]}>
          <Text style={styles.hour}>{clock(b)}</Text>
        </View>
      ))}
      <View style={[styles.axis, { height: axisH }]} />
      {entries.map((e, i) => {
        const centre = tops[i] + h(e) / 2;
        return (
          <View key={e.key}>
            <View style={[styles.axisDot, { top: y(e.minute) - 5 }]} />
            <View
              style={[
                styles.leader,
                {
                  top: Math.min(y(e.minute), centre),
                  height: Math.abs(centre - y(e.minute)) + 1,
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={e.meal ? e.meal.name : "Unfinished meal"}
              onLayout={(ev) => {
                const height = Math.round(ev.nativeEvent.layout.height);
                if (heights[e.key] !== height)
                  setHeights((prev) => ({ ...prev, [e.key]: height }));
              }}
              onPress={() =>
                e.meal ? openMeal(e.meal.id) : router.push("/meal-logger")
              }
              style={[
                styles.label,
                !e.meal && styles.unfinished,
                { top: tops[i] },
              ]}
            >
              {e.meal ? (
                <>
                  <DotLine
                    bold
                    parts={[
                      timeLabel(e.meal),
                      e.meal.name,
                      `≈ ${e.meal.kcal} kcal`,
                    ]}
                  />
                  <DotLine parts={e.meal.mains} />
                  <Text style={styles.macros}>{macros(e.meal)}</Text>
                </>
              ) : (
                <View style={styles.unfinishedRow}>
                  <Icon name="pencil" size={18} color={colors.primary} />
                  <Text style={styles.labelName}>
                    {clock(e.minute)} · Unfinished meal
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16 },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navArrow: { padding: 10 },
  dayTitle: {
    fontSize: fontSizes.title,
    fontWeight: "700",
    color: colors.text,
  },
  pills: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.background,
  },
  empty: {
    fontSize: fontSizes.body,
    color: colors.muted,
    textAlign: "center",
    marginVertical: 40,
  },
  gridLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderTopColor: "#ececec",
  },
  hour: {
    width: 44,
    fontSize: fontSizes.small,
    color: colors.muted,
    marginTop: 2,
  },
  axis: {
    position: "absolute",
    left: 52,
    width: 2,
    backgroundColor: "#d0d0d0",
  },
  axisDot: {
    position: "absolute",
    left: 48,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  leader: {
    position: "absolute",
    left: 62,
    width: 12,
    borderRightWidth: 1,
    borderRightColor: colors.primary,
  },
  label: {
    position: "absolute",
    left: 80,
    right: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.aiBubble,
    gap: 3,
  },
  unfinished: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.primary,
  },
  unfinishedRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dotLine: { flexDirection: "row", flexWrap: "wrap" },
  labelName: {
    fontSize: fontSizes.body,
    fontWeight: "600",
    color: colors.text,
  },
  labelBody: { fontSize: fontSizes.body, color: colors.text },
  macros: { fontSize: fontSizes.small, color: colors.muted },
  logButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  logText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.onPrimary,
  },
  totalKcal: {
    fontSize: fontSizes.title,
    fontWeight: "700",
    color: colors.text,
  },
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  check: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
  checkDone: { backgroundColor: colors.success },
});
