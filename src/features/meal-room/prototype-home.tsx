// PROTOTYPE, throwaway: two home screens on / with ?variant=H1|H2: the three
// links and the Mark Yesterday / Today Completed row.
// H1: plain links, two text buttons. H2: big entry buttons, two day tiles.
import { Link, router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import {
  PrototypeSwitcher,
  SWITCHER_SPACE,
} from "@/components/ui/prototype-switcher";
import { colors, fontSizes } from "@/components/ui/theme";

import {
  dayDate,
  macros,
  mealsOf,
  totalsOf,
  useStore,
} from "./prototype-store";
import { useCompletedToggle } from "./prototype-shared";

const VARIANTS = [
  { key: "H1", name: "Links + text buttons" },
  { key: "H2", name: "Big buttons + day tiles" },
];

export function HomePrototypeScreen() {
  const { variant = "H1" } = useLocalSearchParams<{ variant?: string }>();
  const current = VARIANTS.find((v) => v.key === variant) ?? VARIANTS[0];
  return (
    <View style={styles.screen}>
      <View style={{ height: SWITCHER_SPACE }} />
      {current.key === "H1" ? <Plain /> : <Tiles />}
      <PrototypeSwitcher
        variants={VARIANTS}
        current={current.key}
        state="home"
      />
    </View>
  );
}

function Plain() {
  return (
    <View style={{ gap: 14 }}>
      <Text style={styles.muted}>Today is: {dayDate(0)}</Text>
      <Link href="/meal-logger" style={styles.link}>
        Meal Logger
      </Link>
      <Link href="/meal-room-prototype" style={styles.link}>
        Meal Room
      </Link>
      <Link href="/weight-room" style={styles.link}>
        Weight Room
      </Link>
      <View style={styles.row}>
        <MarkText daysAgo={1} label="Yesterday" />
        <MarkText daysAgo={0} label="Today" />
      </View>
    </View>
  );
}

function MarkText({ daysAgo, label }: { daysAgo: number; label: string }) {
  const { isCompleted, toggle } = useCompletedToggle(daysAgo);
  return (
    <Pressable
      onPress={toggle}
      style={[styles.textButton, isCompleted && styles.done]}
    >
      <Text style={[styles.textButtonLabel, isCompleted && { color: "#fff" }]}>
        {isCompleted ? `✓ ${label} completed` : `Mark ${label} Completed`}
      </Text>
    </Pressable>
  );
}

function Tiles() {
  return (
    <View style={{ gap: 14 }}>
      <Pressable
        onPress={() => router.push("/meal-logger")}
        style={[styles.big, { backgroundColor: colors.primary }]}
      >
        <Text style={[styles.bigText, { color: "#fff" }]}>🎙 Log a meal</Text>
      </Pressable>
      <View style={styles.row}>
        <Pressable
          onPress={() => router.push("/meal-room-prototype")}
          style={[styles.big, styles.flex]}
        >
          <Text style={styles.bigText}>🍽 Meal Room</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push("/weight-room")}
          style={[styles.big, styles.flex]}
        >
          <Text style={styles.bigText}>⚖️ Weight Room</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <DayTile daysAgo={1} label="Yesterday" />
        <DayTile daysAgo={0} label="Today" />
      </View>
    </View>
  );
}

function DayTile({ daysAgo, label }: { daysAgo: number; label: string }) {
  const { meals } = useStore();
  const { isCompleted, toggle } = useCompletedToggle(daysAgo);
  const day = mealsOf(meals, daysAgo);
  const t = totalsOf(day);
  return (
    <Pressable
      onPress={toggle}
      style={[
        styles.tile,
        isCompleted && {
          backgroundColor: "#e3f6e9",
          borderColor: colors.success,
        },
      ]}
    >
      <View style={[styles.circle, isCompleted && styles.done]}>
        <Text style={[styles.check, isCompleted && { color: "#fff" }]}>✓</Text>
      </View>
      <Text style={styles.tileTitle}>{label}</Text>
      <Text style={styles.muted}>
        {day.length} meals · {t.kcal.toLocaleString("en-US")} kcal
      </Text>
      <Text style={styles.muted}>{macros(t)}</Text>
      <Text style={styles.small}>
        {isCompleted ? "Completed" : "Tap to mark completed"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, backgroundColor: colors.background },
  muted: { fontSize: fontSizes.body, color: colors.muted },
  small: { fontSize: fontSizes.small, color: colors.muted },
  link: { fontSize: fontSizes.button, color: colors.primary },
  row: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  textButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  textButtonLabel: {
    fontSize: fontSizes.body,
    color: colors.success,
    fontWeight: "600",
    textAlign: "center",
  },
  done: { backgroundColor: colors.success, borderColor: colors.success },
  big: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingVertical: 22,
    alignItems: "center",
  },
  bigText: { fontSize: fontSizes.title, fontWeight: "700", color: colors.text },
  tile: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 14,
    gap: 4,
    alignItems: "center",
  },
  circle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  check: { fontSize: 26, color: colors.success, fontWeight: "700" },
  tileTitle: {
    fontSize: fontSizes.button,
    fontWeight: "700",
    color: colors.text,
  },
});
