// PROTOTYPE, throwaway: two Weekly Meals layouts on /weekly-meals-prototype,
// switchable with ?variant=W1|W2. The app is locked to portrait, so the screen
// is drawn rotated: turn the phone sideways. The real one locks to landscape.
// W1: day columns listing meal names. W2: day columns on a shared time grid.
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

import { PrototypeSwitcher } from "@/components/ui/prototype-switcher";
import { colors, fontSizes } from "@/components/ui/theme";

import {
  clock,
  dateOf,
  type FakeMeal,
  mealsOf,
  timeLabel,
  totalsOf,
  useStore,
} from "./prototype-store";
import { GREEN, MealDetails } from "./prototype-shared";

const VARIANTS = [
  { key: "W1", name: "Name columns" },
  { key: "W2", name: "Time grid" },
];

// Weeks back the arrows reach.
const OLDEST_WEEK = 2;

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
  const { variant = "W1", week = "0" } = useLocalSearchParams<{
    variant?: string;
    week?: string;
  }>();
  const weeksAgo = Number(week);
  const { width, height } = useWindowDimensions();
  const { meals } = useStore();
  const [openId, setOpenId] = useState<string | null>(null);
  const days = weekDays(weeksAgo);
  const current = VARIANTS.find((v) => v.key === variant) ?? VARIANTS[0];
  const first = dateOf(days[0].daysAgo);
  const last = dateOf(days[6].daysAgo);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <View style={{ flex: 1, backgroundColor: "#222" }}>
      <View
        style={{
          position: "absolute",
          width: height,
          height: width,
          left: (width - height) / 2,
          top: (height - width) / 2,
          transform: [{ rotate: "90deg" }],
          backgroundColor: colors.background,
          paddingTop: 52,
        }}
      >
        <View style={styles.top}>
          <Pressable onPress={() => router.back()} style={styles.topButton}>
            <Text style={styles.link}>‹ Meal Room</Text>
          </Pressable>
          <View style={styles.weekNav}>
            <Pressable
              disabled={weeksAgo >= OLDEST_WEEK}
              onPress={() => router.setParams({ week: String(weeksAgo + 1) })}
            >
              <Text
                style={[styles.arrow, weeksAgo >= OLDEST_WEEK && styles.off]}
              >
                ‹
              </Text>
            </Pressable>
            <Text style={styles.weekTitle}>
              {fmt(first)} – {fmt(last)}
            </Text>
            <Pressable
              disabled={weeksAgo === 0}
              onPress={() => router.setParams({ week: String(weeksAgo - 1) })}
            >
              <Text style={[styles.arrow, weeksAgo === 0 && styles.off]}>
                ›
              </Text>
            </Pressable>
          </View>
          <View style={styles.topButton} />
        </View>
        {current.key === "W1" ? (
          <NameColumns
            days={days}
            meals={meals}
            open={(m) => setOpenId(m.id)}
          />
        ) : (
          <TimeGrid days={days} meals={meals} open={(m) => setOpenId(m.id)} />
        )}
        <PrototypeSwitcher
          variants={VARIANTS}
          current={current.key}
          state={`week −${weeksAgo}`}
        />
      </View>
      <MealDetails
        meal={meals.find((m) => m.id === openId) ?? null}
        onClose={() => setOpenId(null)}
      />
    </View>
  );
}

type Props = { days: Day[]; meals: FakeMeal[]; open: (m: FakeMeal) => void };

function DayHeader({ day, meals }: { day: Day; meals: FakeMeal[] }) {
  const t = totalsOf(meals);
  const date = dateOf(day.daysAgo);
  return (
    <Pressable
      disabled={day.future}
      onPress={() =>
        router.push({
          pathname: "/meal-room-prototype",
          params: { day: String(day.daysAgo) },
        })
      }
      style={styles.header}
    >
      <Text style={styles.dayName}>
        {date.toLocaleDateString("en-US", { weekday: "short" })}{" "}
        {date.getDate()}
        {day.daysAgo === 0 ? " · today" : ""}
      </Text>
      {day.future ? null : (
        <>
          <Text style={styles.small}>
            {meals.length} meals · {t.kcal.toLocaleString("en-US")} kcal
          </Text>
          <Text style={styles.small}>
            P:{Math.round(t.p)} C:{Math.round(t.c)} F:{Math.round(t.f)}
          </Text>
        </>
      )}
    </Pressable>
  );
}

function Column({ day, children }: { day: Day; children: React.ReactNode }) {
  const { completed } = useStore();
  return (
    <View
      style={[
        styles.column,
        completed.has(day.daysAgo) && { backgroundColor: GREEN },
        day.future && { backgroundColor: "#f0f0f0" },
      ]}
    >
      {children}
    </View>
  );
}

// ---------- W1: name columns ----------

function NameColumns({ days, meals, open }: Props) {
  return (
    <View style={styles.columns}>
      {days.map((day) => {
        const dayMeals = mealsOf(meals, day.daysAgo);
        return (
          <Column key={day.daysAgo} day={day}>
            <DayHeader day={day} meals={dayMeals} />
            <ScrollView contentContainerStyle={{ gap: 6, padding: 4 }}>
              {dayMeals.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => open(m)}
                  style={styles.chip}
                >
                  <Text style={styles.time}>{timeLabel(m)}</Text>
                  <Text style={styles.name}>{m.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Column>
        );
      })}
    </View>
  );
}

// ---------- W2: time grid ----------

const PX_PER_MIN = 0.42;
const BLOCK = 34;

function TimeGrid({ days, meals, open }: Props) {
  const week = days.flatMap((d) => mealsOf(meals, d.daysAgo));
  const mins = week.map((m) => m.minute);
  const start = mins.length
    ? Math.max(0, Math.floor(Math.min(...mins) / 120) * 120)
    : 6 * 60;
  const end = mins.length
    ? Math.min(24 * 60, Math.ceil((Math.max(...mins) + 60) / 120) * 120)
    : 22 * 60;
  const gridH = (end - start) * PX_PER_MIN + BLOCK;
  const lines = [];
  for (let b = start; b <= end; b += 120) lines.push(b);

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.columns, { flex: 0, paddingLeft: 44 }]}>
        {days.map((day) => (
          <Column key={day.daysAgo} day={day}>
            <DayHeader day={day} meals={mealsOf(meals, day.daysAgo)} />
          </Column>
        ))}
      </View>
      <ScrollView>
        <View style={{ height: gridH, flexDirection: "row" }}>
          <View style={{ width: 44 }}>
            {lines.map((b) => (
              <Text
                key={b}
                style={[
                  styles.small,
                  {
                    position: "absolute",
                    top: (b - start) * PX_PER_MIN - 6,
                    left: 4,
                  },
                ]}
              >
                {clock(b)}
              </Text>
            ))}
          </View>
          {lines.map((b) => (
            <View
              key={b}
              style={[styles.gridLine, { top: (b - start) * PX_PER_MIN }]}
            />
          ))}
          {days.map((day) => {
            const dayMeals = mealsOf(meals, day.daysAgo);
            let bottom = -Infinity;
            return (
              <Column key={day.daysAgo} day={day}>
                {dayMeals.map((m) => {
                  const top = Math.max(
                    (m.minute - start) * PX_PER_MIN,
                    bottom + 2,
                  );
                  bottom = top + BLOCK;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => open(m)}
                      style={[styles.block, { top }]}
                    >
                      <Text numberOfLines={1} style={styles.name}>
                        {m.name}
                      </Text>
                      <Text numberOfLines={1} style={styles.small}>
                        {timeLabel(m)} · {m.kcal}
                      </Text>
                    </Pressable>
                  );
                })}
              </Column>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
  },
  topButton: { width: 110 },
  link: { color: colors.primary, fontSize: fontSizes.body },
  weekNav: { flexDirection: "row", alignItems: "center", gap: 18 },
  arrow: { fontSize: 28, color: colors.text },
  off: { color: colors.border },
  weekTitle: {
    fontSize: fontSizes.button,
    fontWeight: "700",
    color: colors.text,
  },
  columns: { flex: 1, flexDirection: "row", padding: 6, gap: 4 },
  column: { flex: 1, borderRadius: 8, backgroundColor: colors.canvas },
  header: {
    padding: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 1,
  },
  dayName: { fontSize: fontSizes.body, fontWeight: "700", color: colors.text },
  small: { fontSize: 11, color: colors.muted },
  chip: {
    backgroundColor: colors.background,
    borderRadius: 6,
    padding: 5,
    borderWidth: 1,
    borderColor: colors.border,
  },
  time: { fontSize: 11, color: colors.primary, fontWeight: "600" },
  name: { fontSize: 13, color: colors.text, fontWeight: "600" },
  gridLine: {
    position: "absolute",
    left: 44,
    right: 0,
    borderTopWidth: 1,
    borderTopColor: "#ececec",
  },
  block: {
    position: "absolute",
    left: 3,
    right: 3,
    height: BLOCK,
    borderRadius: 6,
    paddingHorizontal: 4,
    justifyContent: "center",
    backgroundColor: colors.fill,
  },
});
