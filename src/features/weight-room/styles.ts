import { StyleSheet } from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";

/** The part of the plot under the weight window, in %, so the lowest bodyweight still draws a bar. */
export const BAR_BASE = 10;
// Room above a full-height bar for its label; the axis starts at the same height.
const PLOT_TOP = 20;
// The day letter and its gap under each plot.
const PLOT_BOTTOM = 28;
const DASH_WIDTH = 4;
const DASH_GAP = 4;
// A fixed line height, so each axis label can sit centred on its dashed line.
const AXIS_LABEL_HEIGHT = 16;
const HELP_SIZE = 22;
// The title, the trend row and the averages line under it.
const HEADER_HEIGHT = 76;
/** Enough dashes for a wide phone; the line clips the rest. */
export const DASH_COUNT = 60;

export const styles = StyleSheet.create({
  // Shared
  dimmed: { opacity: 0.5 },
  buttonText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.onPrimary,
  },
  muted: { fontSize: fontSizes.body, color: colors.muted },
  error: { fontSize: fontSizes.body, color: colors.error },

  // Screen
  screen: { flex: 1 },
  content: { flex: 1, padding: 24, gap: 12 },
  // Room above for the button's float.
  logRow: { alignItems: "center", paddingTop: 8 },
  logButton: {
    height: 56,
    paddingHorizontal: 24,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },

  // Trend header
  // A fixed height, so the chart sits still whatever the trend shows.
  header: { height: HEADER_HEIGHT, gap: 4 },
  weekTitle: {
    fontSize: fontSizes.title,
    fontWeight: "600",
    color: colors.text,
  },
  subtitles: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  // The "?" button's height, so the dates line up with the trend.
  dates: {
    fontSize: fontSizes.body,
    lineHeight: HELP_SIZE,
    color: colors.muted,
  },
  trendColumn: { gap: 2 },
  trendRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  trend: { fontSize: fontSizes.small, color: colors.muted },
  averages: { flexDirection: "row", alignItems: "center", gap: 4 },
  help: {
    width: HELP_SIZE,
    height: HELP_SIZE,
    borderRadius: HELP_SIZE / 2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  helpText: {
    fontSize: fontSizes.small,
    fontWeight: "600",
    color: colors.muted,
  },
  centered: { justifyContent: "center", padding: 24 },
  backdropFill: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 },
  dialog: {
    padding: 24,
    gap: 12,
    borderRadius: 16,
    backgroundColor: colors.background,
  },

  // Week chart
  chart: { flexDirection: "row", height: 240, gap: 4 },
  axis: { paddingTop: PLOT_TOP, paddingBottom: PLOT_BOTTOM },
  // A fixed width: its labels are absolute, so they don't size it.
  axisRange: { flex: 1, width: 44 },
  // Android adds font padding that would push the text off centre.
  axisLabel: {
    fontSize: fontSizes.small,
    lineHeight: AXIS_LABEL_HEIGHT,
    includeFontPadding: false,
    color: colors.muted,
  },
  axisTop: { position: "absolute", top: -AXIS_LABEL_HEIGHT / 2, right: 0 },
  // A % bottom can't take half a label off, so a translate does.
  axisBottom: {
    position: "absolute",
    bottom: `${BAR_BASE}%`,
    right: 0,
    transform: [{ translateY: AXIS_LABEL_HEIGHT / 2 }],
  },
  days: { flex: 1, flexDirection: "row", gap: 4 },
  // Over the plots, from the top of a full bar down to the top of the base.
  window: {
    pointerEvents: "none",
    position: "absolute",
    top: PLOT_TOP,
    bottom: PLOT_BOTTOM,
    left: 0,
    right: 0,
  },
  windowTop: { top: 0 },
  windowBottom: { bottom: `${BAR_BASE}%` },
  // Clips the dashes that don't fit the width.
  dashedLine: {
    position: "absolute",
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: DASH_GAP,
    overflow: "hidden",
  },
  dash: {
    width: DASH_WIDTH,
    height: 1,
    backgroundColor: colors.border,
  },
  column: { flex: 1, alignItems: "center", gap: 6 },
  plot: {
    flex: 1,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingTop: PLOT_TOP,
  },
  bar: {
    alignSelf: "stretch",
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  barLabel: {
    position: "absolute",
    top: -18,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: fontSizes.small,
    color: colors.text,
  },
  missing: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.muted,
  },
  letter: { fontSize: fontSizes.body, fontWeight: "700", color: colors.text },
  readOnlyLetter: {
    fontSize: fontSizes.body,
    fontWeight: "400",
    color: colors.readOnly,
  },

  // Week picker
  picker: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  arrow: { paddingHorizontal: 4 },
  // Shrinks on narrow phones, so 3 cards and both arrows always fit.
  card: {
    flex: 1,
    maxWidth: 72,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
    overflow: "hidden",
  },
  selectedCard: { borderWidth: 2, borderColor: colors.primary },
  lockedCard: { borderStyle: "dashed" },
  fill: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.fill,
  },
  cardLabel: {
    fontSize: fontSizes.small,
    textAlign: "center",
    color: colors.text,
  },
  lockedLabel: {
    fontSize: fontSizes.small,
    textAlign: "center",
    color: colors.readOnly,
  },

  // Bodyweight sheet
  backdrop: { flex: 1, backgroundColor: colors.backdrop },
  backdropTap: { flex: 1 },
  sheet: {
    padding: 24,
    paddingBottom: 40,
    gap: 12,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: colors.background,
  },
  sheetTitle: {
    fontSize: fontSizes.title,
    fontWeight: "600",
    color: colors.text,
  },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: fontSizes.button,
    color: colors.text,
    backgroundColor: colors.field,
  },
  button: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  answers: { flexDirection: "row", gap: 12 },
  answer: { flex: 1 },
  secondary: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  secondaryText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.text,
  },
  reason: { fontSize: fontSizes.button, color: colors.text },
});
