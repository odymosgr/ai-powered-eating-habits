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
// Pixels per minute: a 2-hour band is 44 high when nothing stretches it.
const SCALE = 44 / 120;
const GAP = 10;
// Room for the first hour label above the axis, and below the last.
const TOP = 10;
const BOTTOM = 18;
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
        <View style={{ gap: 14, marginTop: 28 }}>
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
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          isCompleted ? "Day completed" : "Mark day completed"
        }
        disabled={!inWindow(daysAgo)}
        onPress={toggle}
        style={[styles.bar, { paddingBottom: 14 + insets.bottom }]}
      >
        {/* As wide as the check, so the totals sit in the middle. */}
        <View style={{ width: 52 }} />
        <View style={{ flex: 1, alignItems: "center" }}>
          <Text style={styles.totalKcal}>
            ≈ {t.kcal.toLocaleString("en-US")} kcal
          </Text>
          <Text style={shared.muted}>{macros(t)}</Text>
        </View>
        <View style={[styles.check, isCompleted && styles.checkDone]}>
          <Icon
            name="check"
            size={26}
            color={isCompleted ? colors.onPrimary : colors.success}
          />
        </View>
      </Pressable>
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
function DotLine({
  parts,
  bold,
  last,
}: {
  parts: string[];
  bold?: boolean;
  // A muted last part, e.g. the macros, kept on the line when it fits.
  last?: string;
}) {
  return (
    <View style={styles.dotLine}>
      {parts.map((p, i) => (
        <Text key={i} style={bold ? styles.labelName : styles.labelBody}>
          {p}
          {i < parts.length - 1 || last ? " · " : ""}
        </Text>
      ))}
      {last ? <Text style={styles.labelBody}>{last}</Text> : null}
    </View>
  );
}

// Meals at the same minute share one dot and stack in one group.
type Group = { minute: number; entries: Entry[] };

function Timeline({ entries }: { entries: Entry[] }) {
  const [heights, setHeights] = useState<Record<number, number>>({});
  const groups: Group[] = [];
  for (const e of entries) {
    const last = groups[groups.length - 1];
    if (last && last.minute === e.minute) last.entries.push(e);
    else groups.push({ minute: e.minute, entries: [e] });
  }
  const h = (g: Group) => heights[g.minute] ?? GUESS_H * g.entries.length;
  const first = groups[0].minute;
  const lastMinute = groups[groups.length - 1].minute;
  const start = Math.max(0, Math.floor(first / BAND) * BAND - BAND);
  const end = Math.min(
    24 * 60,
    Math.floor(lastMinute / BAND) * BAND + 2 * BAND,
  );
  // The time axis stretches instead of moving cards off their dots: each
  // group sits where the time scale puts it, or just below the one above,
  // and the axis bends so its dot is always level with the group's middle.
  const anchors: { minute: number; y: number }[] = [{ minute: start, y: TOP }];
  let bottom = 0;
  for (const g of groups) {
    const prev = anchors[anchors.length - 1];
    const wanted = prev.y + (g.minute - prev.minute) * SCALE;
    const y = Math.max(wanted, bottom + GAP + h(g) / 2, TOP + h(g) / 2);
    anchors.push({ minute: g.minute, y });
    bottom = y + h(g) / 2;
  }
  const lastAnchor = anchors[anchors.length - 1];
  anchors.push({
    minute: end,
    y: Math.max(lastAnchor.y + (end - lastAnchor.minute) * SCALE, bottom + GAP),
  });
  const y = (minute: number) => {
    for (let i = 1; i < anchors.length; i++) {
      const a = anchors[i - 1];
      const b = anchors[i];
      if (minute <= b.minute) {
        if (b.minute === a.minute) return b.y;
        return (
          a.y + ((minute - a.minute) / (b.minute - a.minute)) * (b.y - a.y)
        );
      }
    }
    return anchors[anchors.length - 1].y;
  };
  const lines = [];
  for (let b = start; b <= end; b += BAND) lines.push(b);
  const height = y(end) + BOTTOM;

  return (
    <View style={{ height, marginTop: 12 }}>
      {lines.map((b) => (
        <View key={b} style={[styles.gridLine, { top: y(b) }]}>
          <Text style={styles.hour}>{clock(b)}</Text>
        </View>
      ))}
      <View style={[styles.axis, { top: TOP, height: y(end) - TOP }]} />
      {groups.map((g) => (
        <View key={g.minute}>
          <View style={[styles.axisDot, { top: y(g.minute) - 5 }]} />
          <View
            onLayout={(ev) => {
              const measured = Math.round(ev.nativeEvent.layout.height);
              if (heights[g.minute] !== measured)
                setHeights((prev) => ({ ...prev, [g.minute]: measured }));
            }}
            style={[styles.group, { top: y(g.minute) - h(g) / 2 }]}
          >
            {g.entries.map((e) => (
              <Card key={e.key} entry={e} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function Card({ entry: e }: { entry: Entry }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={e.meal ? e.meal.name : "Unfinished meal"}
      onPress={() =>
        e.meal ? openMeal(e.meal.id) : router.push("/meal-logger")
      }
      style={[styles.label, !e.meal && styles.unfinished]}
    >
      {e.meal ? (
        <>
          <DotLine
            bold
            parts={[timeLabel(e.meal), e.meal.name, `≈ ${e.meal.kcal} kcal`]}
          />
          <DotLine parts={e.meal.mains} last={macros(e.meal)} />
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
  group: { position: "absolute", left: 80, right: 0, gap: 8 },
  label: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    // A touch darker than the hour lines, so a card reads on any day colour.
    borderWidth: 1,
    borderColor: "#c4c4c4",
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
