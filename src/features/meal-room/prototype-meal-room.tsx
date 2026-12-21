// PROTOTYPE, throwaway: three Meal Room layouts on /meal-room-prototype,
// switchable with ?variant=A|B|C; ?day= is days before today.
// A: stretch timeline, 2-hour bands that grow to fit their meals.
// B: rail agenda, gaps collapsed, totals first, a week strip to move.
// C: day at a glance, the whole eating window fits one screen.
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import {
  PrototypeSwitcher,
  SWITCHER_SPACE,
} from "@/components/ui/prototype-switcher";
import { colors, fontSizes } from "@/components/ui/theme";

import {
  BODYWEIGHTS,
  clock,
  dayDate,
  dayTitle,
  type FakeMeal,
  macros,
  mealsOf,
  timeLabel,
  totalsOf,
  UNFINISHED,
  useStore,
} from "./prototype-store";
import {
  CompletedButton,
  DayCommentPlaceholder,
  GREEN,
  LogMealButton,
  MealDetails,
  openWeeklyMeals,
  openWeightRoom,
  s as shared,
  useCompletedToggle,
} from "./prototype-shared";

const VARIANTS = [
  { key: "A", name: "Stretch timeline" },
  { key: "B", name: "Rail agenda" },
  { key: "C", name: "Day at a glance" },
];

// The oldest day the arrows reach: the week before sign-up, in the real app.
const OLDEST = 13;

type DayProps = {
  daysAgo: number;
  meals: FakeMeal[];
  open: (m: FakeMeal) => void;
};

export function MealRoomPrototypeScreen() {
  const { variant = "A", day = "0" } = useLocalSearchParams<{
    variant?: string;
    day?: string;
  }>();
  const daysAgo = Number(day);
  const { meals, completed } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const dayMeals = mealsOf(meals, daysAgo);
  const props: DayProps = {
    daysAgo,
    meals: dayMeals,
    open: (m) => setOpenId(m.id),
  };
  const current = VARIANTS.find((v) => v.key === variant) ?? VARIANTS[0];

  return (
    <View
      style={[
        styles.screen,
        completed.has(daysAgo) && { backgroundColor: GREEN },
      ]}
    >
      {current.key === "A" && <StretchTimeline {...props} />}
      {current.key === "B" && <RailAgenda {...props} />}
      {current.key === "C" && <DayAtAGlance {...props} />}
      <MealDetails
        meal={meals.find((m) => m.id === openId) ?? null}
        onClose={() => setOpenId(null)}
      />
      <PrototypeSwitcher
        variants={VARIANTS}
        current={current.key}
        state={`${dayDate(daysAgo)} · ${dayMeals.length} meals`}
      />
    </View>
  );
}

const goDay = (daysAgo: number) =>
  router.setParams({ day: String(Math.max(0, Math.min(OLDEST, daysAgo))) });

// ---------- shared small bits ----------

function DayNav({ daysAgo }: { daysAgo: number }) {
  return (
    <View style={styles.nav}>
      <Pressable
        disabled={daysAgo >= OLDEST}
        onPress={() => goDay(daysAgo + 1)}
        style={styles.navArrow}
      >
        <Text style={[styles.arrowText, daysAgo >= OLDEST && styles.off]}>
          ‹
        </Text>
      </Pressable>
      <View style={{ alignItems: "center" }}>
        <Text style={styles.dayTitle}>{dayTitle(daysAgo)}</Text>
        <Text style={shared.muted}>{dayDate(daysAgo)}</Text>
      </View>
      <Pressable
        disabled={daysAgo === 0}
        onPress={() => goDay(daysAgo - 1)}
        style={styles.navArrow}
      >
        <Text style={[styles.arrowText, daysAgo === 0 && styles.off]}>›</Text>
      </Pressable>
    </View>
  );
}

function Bodyweight({ daysAgo }: { daysAgo: number }) {
  const bw = BODYWEIGHTS[daysAgo];
  return (
    <Pressable onPress={openWeightRoom} style={styles.bw}>
      <Text style={shared.body}>⚖️ {bw ? `${bw.toFixed(1)} kg` : "?"}</Text>
    </Pressable>
  );
}

function WeekButton() {
  return (
    <Pressable onPress={openWeeklyMeals} style={styles.bw}>
      <Text style={shared.body}>🗓 Week</Text>
    </Pressable>
  );
}

function MealRow({ meal, onPress }: { meal: FakeMeal; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.mealName}>{meal.name}</Text>
        <Text style={styles.kcal}>{meal.kcal} kcal</Text>
      </View>
      <View style={styles.cardTop}>
        <Text style={[shared.muted, { flex: 1 }]}>
          {meal.mains.join(" · ")}
        </Text>
        <Text style={shared.muted}>{macros(meal)}</Text>
      </View>
    </Pressable>
  );
}

function UnfinishedRow() {
  return (
    <Pressable
      onPress={() => router.push("/meal-logger")}
      style={styles.unfinished}
    >
      <Text style={shared.body}>✏️ Unfinished meal · tap to continue</Text>
    </Pressable>
  );
}

function Totals({ meals }: { meals: FakeMeal[] }) {
  const t = totalsOf(meals);
  return (
    <View style={styles.totals}>
      <Text style={styles.totalKcal}>
        ≈ {t.kcal.toLocaleString("en-US")} kcal
      </Text>
      <Text style={shared.body}>{macros(t)}</Text>
      <Text style={shared.muted}>Rough estimate</Text>
    </View>
  );
}

function Bottom({ daysAgo, meals }: { daysAgo: number; meals: FakeMeal[] }) {
  return (
    <View style={{ gap: 12, marginTop: 16 }}>
      <LogMealButton daysAgo={daysAgo} />
      <DayCommentPlaceholder />
      <Totals meals={meals} />
      <CompletedButton daysAgo={daysAgo} />
    </View>
  );
}

function Empty() {
  return (
    <Text style={[shared.muted, { textAlign: "center", marginVertical: 40 }]}>
      No meals logged for this day.
    </Text>
  );
}

const hasUnfinished = (daysAgo: number) => daysAgo === UNFINISHED.daysAgo;

// ---------- A: stretch timeline ----------

const BAND = 120;
const EMPTY_BAND = 34;

function StretchTimeline({ daysAgo, meals, open }: DayProps) {
  const unfinished = hasUnfinished(daysAgo);
  const minutes = [
    ...meals.map((m) => m.minute),
    ...(unfinished ? [UNFINISHED.minute] : []),
  ];
  const first = minutes.length ? Math.min(...minutes) : 8 * 60;
  const last = minutes.length ? Math.max(...minutes) : 20 * 60;
  // One empty band either side of the meals, on even hours.
  const start = Math.max(0, Math.floor(first / BAND) * BAND - BAND);
  const end = Math.min(24 * 60, Math.floor(last / BAND) * BAND + 2 * BAND);
  const bands = [];
  for (let b = start; b < end; b += BAND) bands.push(b);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <DayNav daysAgo={daysAgo} />
      <View style={styles.headerRow}>
        <Bodyweight daysAgo={daysAgo} />
        <WeekButton />
      </View>
      {meals.length === 0 && !unfinished ? <Empty /> : null}
      {meals.length > 0 || unfinished
        ? bands.map((b) => {
            const inBand = meals.filter(
              (m) => m.minute >= b && m.minute < b + BAND,
            );
            const showUnfinished =
              unfinished &&
              UNFINISHED.minute >= b &&
              UNFINISHED.minute < b + BAND;
            const empty = inBand.length === 0 && !showUnfinished;
            return (
              <View
                key={b}
                style={[styles.band, { minHeight: empty ? EMPTY_BAND : 0 }]}
              >
                <Text style={styles.hour}>{clock(b)}</Text>
                <View style={styles.bandBody}>
                  {inBand.map((m) => (
                    <View key={m.id} style={{ gap: 2 }}>
                      <Text style={styles.time}>{timeLabel(m)}</Text>
                      <MealRow meal={m} onPress={() => open(m)} />
                    </View>
                  ))}
                  {showUnfinished ? (
                    <View style={{ gap: 2 }}>
                      <Text style={styles.time}>
                        {clock(UNFINISHED.minute)}
                      </Text>
                      <UnfinishedRow />
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })
        : null}
      <Bottom daysAgo={daysAgo} meals={meals} />
      <View style={{ height: SWITCHER_SPACE }} />
    </ScrollView>
  );
}

// ---------- B: rail agenda ----------

function WeekStrip({ daysAgo }: { daysAgo: number }) {
  const { completed } = useStore();
  // The 7 days ending at the selected one's week end, newest right.
  const end = Math.max(0, daysAgo - 3);
  const days = [6, 5, 4, 3, 2, 1, 0].map((i) => end + i);
  return (
    <View style={styles.strip}>
      <Pressable onPress={() => goDay(daysAgo + 7)} style={styles.stripArrow}>
        <Text style={styles.arrowText}>‹</Text>
      </Pressable>
      {days.map((d) => {
        const date = new Date();
        date.setDate(date.getDate() - d);
        const selected = d === daysAgo;
        return (
          <Pressable
            key={d}
            onPress={() => goDay(d)}
            style={[
              styles.stripDay,
              completed.has(d) && { backgroundColor: "#bfe8cc" },
              selected && { borderColor: colors.primary, borderWidth: 2 },
            ]}
          >
            <Text style={shared.muted}>
              {date.toLocaleDateString("en-US", { weekday: "narrow" })}
            </Text>
            <Text style={shared.body}>{date.getDate()}</Text>
          </Pressable>
        );
      })}
      <Pressable
        disabled={daysAgo === 0}
        onPress={() => goDay(daysAgo - 7)}
        style={styles.stripArrow}
      >
        <Text style={[styles.arrowText, daysAgo === 0 && styles.off]}>›</Text>
      </Pressable>
    </View>
  );
}

function gapText(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} m` : ""}` : `${m} m`;
}

function RailAgenda({ daysAgo, meals, open }: DayProps) {
  const t = totalsOf(meals);
  const unfinished = hasUnfinished(daysAgo);
  type Entry = { minute: number; meal?: FakeMeal };
  const entries: Entry[] = [
    ...meals.map((m) => ({ minute: m.minute, meal: m })),
    ...(unfinished ? [{ minute: UNFINISHED.minute }] : []),
  ].sort((a, b) => a.minute - b.minute);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <WeekStrip daysAgo={daysAgo} />
      <View style={styles.hero}>
        <View>
          <Text style={styles.dayTitle}>{dayTitle(daysAgo)}</Text>
          <Text style={shared.muted}>{dayDate(daysAgo)}</Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={styles.totalKcal}>
            {t.kcal.toLocaleString("en-US")} kcal
          </Text>
          <Text style={shared.muted}>{macros(t)} · rough</Text>
        </View>
      </View>
      <View style={styles.headerRow}>
        <Bodyweight daysAgo={daysAgo} />
        <WeekButton />
      </View>
      {entries.length === 0 ? <Empty /> : null}
      {entries.map((e, i) => {
        const gap = i > 0 ? e.minute - entries[i - 1].minute : 0;
        return (
          <View key={e.meal?.id ?? "unfinished"}>
            {i > 0 ? (
              <View
                style={[styles.gap, { height: Math.min(64, 10 + gap / 6) }]}
              >
                <View style={styles.rail} />
                {gap >= 120 ? (
                  <Text style={styles.gapText}>⋯ {gapText(gap)}</Text>
                ) : null}
              </View>
            ) : null}
            <View style={styles.railRow}>
              <Text style={styles.railTime}>
                {e.meal ? timeLabel(e.meal) : clock(e.minute)}
              </Text>
              <View style={styles.dot} />
              <View style={{ flex: 1 }}>
                {e.meal ? (
                  <MealRow meal={e.meal} onPress={() => open(e.meal!)} />
                ) : (
                  <UnfinishedRow />
                )}
              </View>
            </View>
          </View>
        );
      })}
      <View style={{ gap: 12, marginTop: 16 }}>
        <LogMealButton daysAgo={daysAgo} />
        <DayCommentPlaceholder />
        <CompletedButton daysAgo={daysAgo} />
      </View>
      <View style={{ height: SWITCHER_SPACE }} />
    </ScrollView>
  );
}

// ---------- C: day at a glance ----------

const LABEL_H = 54;

function DayAtAGlance({ daysAgo, meals, open }: DayProps) {
  const { height } = useWindowDimensions();
  const { isCompleted, toggle } = useCompletedToggle(daysAgo);
  const unfinished = hasUnfinished(daysAgo);
  const all = [
    ...meals.map((m) => ({
      minute: m.minute,
      meal: m as FakeMeal | undefined,
    })),
    ...(unfinished ? [{ minute: UNFINISHED.minute, meal: undefined }] : []),
  ].sort((a, b) => a.minute - b.minute);
  const first = all.length ? all[0].minute : 8 * 60;
  const last = all.length ? all[all.length - 1].minute : 20 * 60;
  const start = Math.max(0, Math.floor(first / BAND) * BAND - BAND);
  const end = Math.min(24 * 60, Math.floor(last / BAND) * BAND + 2 * BAND);
  // The axis takes the screen's height, whatever the meals.
  const axisH = Math.max(all.length * LABEL_H, height - 330);
  const y = (minute: number) => ((minute - start) / (end - start)) * axisH;
  // Labels start at their dot and push down to clear each other, then up
  // from the bottom if they ran off.
  const ys = all.map((e) => y(e.minute) - LABEL_H / 2);
  for (let i = 1; i < ys.length; i++)
    ys[i] = Math.max(ys[i], ys[i - 1] + LABEL_H);
  for (let i = ys.length - 1; i >= 0; i--) {
    const max = i === ys.length - 1 ? axisH - LABEL_H : ys[i + 1] - LABEL_H;
    ys[i] = Math.max(0, Math.min(ys[i], max));
  }
  const lines = [];
  for (let b = start; b <= end; b += BAND) lines.push(b);
  const t = totalsOf(meals);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 0 }]}
      >
        <DayNav daysAgo={daysAgo} />
        <View style={styles.headerRow}>
          <Bodyweight daysAgo={daysAgo} />
          <WeekButton />
        </View>
        {all.length === 0 ? (
          <Empty />
        ) : (
          <View style={{ height: axisH + 12, marginTop: 8 }}>
            {lines.map((b) => (
              <View key={b} style={[styles.gridLine, { top: y(b) }]}>
                <Text style={styles.hour}>{clock(b)}</Text>
              </View>
            ))}
            <View style={[styles.axis, { height: axisH }]} />
            {all.map((e, i) => (
              <View key={e.meal?.id ?? "u"}>
                <View style={[styles.axisDot, { top: y(e.minute) - 5 }]} />
                <View
                  style={[
                    styles.leader,
                    {
                      top: Math.min(y(e.minute), ys[i] + LABEL_H / 2),
                      height: Math.abs(ys[i] + LABEL_H / 2 - y(e.minute)) + 1,
                    },
                  ]}
                />
                <Pressable
                  onPress={() =>
                    e.meal ? open(e.meal) : router.push("/meal-logger")
                  }
                  style={[styles.label, { top: ys[i] }]}
                >
                  {e.meal ? (
                    <>
                      <Text numberOfLines={1} style={styles.labelName}>
                        {timeLabel(e.meal)} · {e.meal.name} · {e.meal.kcal} kcal
                      </Text>
                      <Text numberOfLines={1} style={shared.muted}>
                        {e.meal.mains.join(" · ")} · {macros(e.meal)}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.labelName}>
                      {clock(e.minute)} · ✏️ Unfinished meal
                    </Text>
                  )}
                </Pressable>
              </View>
            ))}
          </View>
        )}
        <View style={{ gap: 12, marginTop: 12 }}>
          <DayCommentPlaceholder />
          <LogMealButton daysAgo={daysAgo} />
        </View>
        <View style={{ height: 90 + SWITCHER_SPACE }} />
      </ScrollView>
      <View style={styles.bar}>
        <View>
          <Text style={styles.totalKcal}>
            ≈ {t.kcal.toLocaleString("en-US")} kcal
          </Text>
          <Text style={shared.muted}>{macros(t)} · rough estimate</Text>
        </View>
        <Pressable
          onPress={toggle}
          style={[
            styles.check,
            isCompleted && { backgroundColor: colors.success },
          ]}
        >
          <Text style={[styles.checkText, isCompleted && { color: "#fff" }]}>
            ✓
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, paddingTop: 64 },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navArrow: { paddingHorizontal: 18, paddingVertical: 6 },
  arrowText: { fontSize: 34, color: colors.text },
  off: { color: colors.border },
  dayTitle: {
    fontSize: fontSizes.title,
    fontWeight: "700",
    color: colors.text,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 10,
  },
  bw: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: colors.background,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
    gap: 4,
    backgroundColor: colors.background,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  mealName: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.text,
    flex: 1,
  },
  kcal: { fontSize: fontSizes.body, fontWeight: "600", color: colors.text },
  unfinished: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.primary,
    borderRadius: 12,
    padding: 10,
    backgroundColor: colors.background,
  },
  totals: { alignItems: "center", gap: 2, paddingVertical: 8 },
  totalKcal: {
    fontSize: fontSizes.title,
    fontWeight: "700",
    color: colors.text,
  },
  band: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#e6e6e6",
    paddingVertical: 6,
  },
  hour: { width: 48, fontSize: fontSizes.small, color: colors.muted },
  bandBody: { flex: 1, gap: 8 },
  time: { fontSize: fontSizes.small, color: colors.primary, fontWeight: "600" },
  strip: { flexDirection: "row", alignItems: "center", gap: 4 },
  stripArrow: { paddingHorizontal: 4 },
  stripDay: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "transparent",
  },
  hero: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginTop: 14,
  },
  gap: { marginLeft: 76, justifyContent: "center" },
  rail: {
    position: "absolute",
    left: 4,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: "#dcdcdc",
  },
  gapText: { marginLeft: 16, fontSize: fontSizes.small, color: colors.muted },
  railRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  railTime: {
    width: 64,
    fontSize: fontSizes.small,
    color: colors.primary,
    fontWeight: "600",
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  gridLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderTopColor: "#ececec",
  },
  axis: {
    position: "absolute",
    left: 56,
    width: 2,
    backgroundColor: "#d0d0d0",
  },
  axisDot: {
    position: "absolute",
    left: 52,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  leader: {
    position: "absolute",
    left: 66,
    width: 14,
    borderRightWidth: 1,
    borderRightColor: colors.primary,
  },
  label: {
    position: "absolute",
    left: 84,
    right: 0,
    height: LABEL_H - 6,
    justifyContent: "center",
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: colors.aiBubble,
  },
  labelName: {
    fontSize: fontSizes.body,
    fontWeight: "600",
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
    padding: 16,
    paddingBottom: 28,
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
  checkText: { fontSize: 24, color: colors.success, fontWeight: "700" },
});
