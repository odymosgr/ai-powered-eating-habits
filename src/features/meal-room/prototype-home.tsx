// PROTOTYPE, throwaway: the home screen, round 2: H2 won (big entry buttons,
// two day tiles that mark yesterday and today completed).
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontSizes } from "@/components/ui/theme";

import { Icon, type IconName } from "./prototype-icons";
import { GREEN, useCompletedToggle } from "./prototype-shared";
import { macros, mealsOf, totalsOf, useStore } from "./prototype-store";

export function HomePrototypeScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: insets.bottom + 16 },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Log a meal"
        onPress={() => router.push("/meal-logger")}
        style={[styles.big, styles.primary, styles.inline]}
      >
        <View style={styles.micCircle}>
          <Icon name="mic" color={colors.onPrimary} size={26} />
        </View>
        <Text style={[styles.bigText, { color: colors.onPrimary }]}>
          Log a meal
        </Text>
      </Pressable>
      <View style={styles.row}>
        <Entry icon="plate" label="Meal Room" href="/meal-room-prototype" />
        <Entry icon="scale" label="Weight Room" href="/weight-room" />
      </View>
      <View style={styles.row}>
        <DayTile daysAgo={1} label="Yesterday" />
        <DayTile daysAgo={0} label="Today" />
      </View>
    </ScrollView>
  );
}

function Entry({
  icon,
  label,
  href,
}: {
  icon: IconName;
  label: string;
  href: "/meal-room-prototype" | "/weight-room";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push(href)}
      style={[styles.big, styles.flex]}
    >
      <Icon name={icon} size={28} />
      <Text style={styles.entryText}>{label}</Text>
    </Pressable>
  );
}

function DayTile({ daysAgo, label }: { daysAgo: number; label: string }) {
  const { meals } = useStore();
  const { isCompleted, toggle } = useCompletedToggle(daysAgo);
  const day = mealsOf(meals, daysAgo);
  const t = totalsOf(day);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Mark ${label} completed`}
      onPress={toggle}
      style={[styles.tile, isCompleted && styles.tileDone]}
    >
      <View style={[styles.circle, isCompleted && styles.circleDone]}>
        <Icon
          name="check"
          size={28}
          color={isCompleted ? colors.onPrimary : colors.success}
        />
      </View>
      <Text style={styles.tileTitle}>{label}</Text>
      <Text style={styles.muted}>
        {day.length} meals · ≈ {t.kcal.toLocaleString("en-US")} kcal
      </Text>
      <Text style={styles.muted}>{macros(t)}</Text>
      <Text style={styles.small}>
        {isCompleted ? "Completed" : "Tap to mark completed"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14 },
  muted: { fontSize: fontSizes.body, color: colors.muted, textAlign: "center" },
  small: { fontSize: fontSizes.small, color: colors.muted },
  row: { flexDirection: "row", gap: 12 },
  flex: { flex: 1 },
  big: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    paddingVertical: 20,
    alignItems: "center",
    gap: 8,
  },
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  inline: { flexDirection: "row", justifyContent: "center", gap: 12 },
  micCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  bigText: { fontSize: fontSizes.title, fontWeight: "700" },
  entryText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.text,
  },
  tile: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 14,
    gap: 4,
    alignItems: "center",
  },
  tileDone: { backgroundColor: GREEN, borderColor: colors.success },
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
  circleDone: { backgroundColor: colors.success },
  tileTitle: {
    fontSize: fontSizes.button,
    fontWeight: "700",
    color: colors.text,
  },
});
