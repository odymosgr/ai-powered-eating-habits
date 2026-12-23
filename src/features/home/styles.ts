import { StyleSheet } from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";

const MIC_CIRCLE = 44;
const CHECK = 56;

const outlined = {
  flex: 1,
  alignItems: "center",
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 18,
} as const;

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingTop: 16, gap: 14 },
  row: { flexDirection: "row", gap: 12 },
  pressed: { opacity: 0.5 },

  // Ways in
  logButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    borderRadius: 18,
    paddingVertical: 20,
    backgroundColor: colors.primary,
  },
  micCircle: {
    width: MIC_CIRCLE,
    height: MIC_CIRCLE,
    borderRadius: MIC_CIRCLE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.onPrimaryFill,
  },
  logText: {
    fontSize: fontSizes.title,
    fontWeight: "700",
    color: colors.onPrimary,
  },
  roomButton: { ...outlined, gap: 8, paddingVertical: 20 },
  roomText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.text,
  },

  // Day tiles
  tile: { ...outlined, gap: 4, padding: 14 },
  completedTile: {
    borderColor: colors.success,
    backgroundColor: colors.completedDay,
  },
  check: {
    width: CHECK,
    height: CHECK,
    marginBottom: 4,
    borderWidth: 2,
    borderRadius: CHECK / 2,
    borderColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
  checkFilled: { backgroundColor: colors.success },
  tileTitle: {
    fontSize: fontSizes.button,
    fontWeight: "700",
    color: colors.text,
  },
  tileLine: {
    fontSize: fontSizes.body,
    color: colors.muted,
    textAlign: "center",
  },
  tileState: {
    fontSize: fontSizes.small,
    color: colors.muted,
    textAlign: "center",
  },
  error: { color: colors.error },
});
