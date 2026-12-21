// PROTOTYPE, throwaway: flips between UI variants through the ?variant= param.
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { fontSizes } from "@/components/ui/theme";

export const SWITCHER_SPACE = 56;

export function PrototypeSwitcher({
  variants,
  current,
  state,
}: {
  variants: { key: string; name: string }[];
  current: string;
  state: string;
}) {
  if (!__DEV__) return null;

  const index = Math.max(
    0,
    variants.findIndex((v) => v.key === current),
  );
  function go(step: number) {
    const next = variants[(index + step + variants.length) % variants.length];
    router.setParams({ variant: next.key });
  }

  return (
    <View pointerEvents="box-none" style={styles.wrap}>
      <View style={styles.pill}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous variant"
          onPress={() => go(-1)}
          style={styles.arrow}
        >
          <Text style={styles.text}>◀</Text>
        </Pressable>
        <View style={styles.label}>
          <Text style={styles.text}>
            {variants[index].key} ({variants[index].name})
          </Text>
          <Text style={styles.state}>{state}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next variant"
          onPress={() => go(1)}
          style={styles.arrow}
        >
          <Text style={styles.text}>▶</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: 6,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 24,
    backgroundColor: "#1b1b1f",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  arrow: { paddingHorizontal: 14, paddingVertical: 8 },
  label: { alignItems: "center", minWidth: 150 },
  text: { fontSize: fontSizes.body, fontWeight: "600", color: "#ffd84d" },
  state: { fontSize: fontSizes.small, color: "#bbbbbb" },
});
