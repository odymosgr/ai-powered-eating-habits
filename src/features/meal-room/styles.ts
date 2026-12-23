import { StyleSheet } from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";

const AXIS_LEFT = 52;
const AXIS_WIDTH = 2;
const DOT = 10;
const CHECK = 52;
const WEEK_BUTTON = 40;

export const styles = StyleSheet.create({
  // Shared
  small: { fontSize: fontSizes.small, color: colors.muted },
  body: { fontSize: fontSizes.body, color: colors.text },
  bold: { fontSize: fontSizes.body, fontWeight: "600", color: colors.text },
  pressed: { opacity: 0.5 },
  // A line in place of the meals.
  empty: {
    fontSize: fontSizes.body,
    color: colors.muted,
    textAlign: "center",
    marginVertical: 40,
  },
  error: {
    fontSize: fontSizes.body,
    color: colors.error,
    textAlign: "center",
    marginVertical: 40,
  },

  // Meal Room
  screen: { flex: 1, backgroundColor: colors.background },
  completedScreen: { backgroundColor: colors.completedDay },
  content: { padding: 16, paddingBottom: 24 },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navArrow: { padding: 10 },
  navDay: { alignItems: "center" },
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
  actions: { gap: 14, marginTop: 28 },
  logButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
    backgroundColor: colors.primary,
  },
  logText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.onPrimary,
  },
  placeholder: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
  },
  placeholderText: {
    fontSize: fontSizes.small,
    color: colors.muted,
    textAlign: "center",
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  barPressed: { backgroundColor: colors.field },
  totals: { flex: 1, alignItems: "center" },
  // As wide as the check, so the totals sit in the middle.
  barSide: { width: CHECK, height: CHECK },
  check: {
    borderWidth: 2,
    borderRadius: CHECK / 2,
    borderColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
  checkFilled: { backgroundColor: colors.success },
  barError: { fontSize: fontSizes.small, color: colors.error },
  totalKcal: {
    fontSize: fontSizes.title,
    fontWeight: "700",
    color: colors.text,
  },

  // Timeline
  timeline: { marginTop: 12 },
  gridLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderTopColor: colors.gridLine,
  },
  hour: {
    width: AXIS_LEFT - 8,
    fontSize: fontSizes.small,
    color: colors.muted,
    marginTop: 2,
  },
  axis: {
    position: "absolute",
    left: AXIS_LEFT,
    width: AXIS_WIDTH,
    backgroundColor: colors.axis,
  },
  // Centred on the axis, and on the time its top is set to.
  dot: {
    position: "absolute",
    left: AXIS_LEFT + AXIS_WIDTH / 2 - DOT / 2,
    marginTop: -DOT / 2,
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.primary,
  },
  group: { position: "absolute", left: 80, right: 0, gap: 8 },
  card: {
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardOutline,
    backgroundColor: colors.aiBubble,
  },
  unfinishedCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderStyle: "dashed",
    borderColor: colors.primary,
    backgroundColor: colors.background,
  },
  parts: { flexDirection: "row", flexWrap: "wrap", flexShrink: 1 },

  // Meal details view
  details: { padding: 20, gap: 16 },
  detailsActions: { flexDirection: "row", gap: 12 },
  detailsButton: {
    flex: 1,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 13,
  },
  removeButton: { borderColor: colors.errorOutline },
  replaceText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.text,
  },
  removeText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.error,
  },
  readOnly: {
    fontSize: fontSizes.small,
    color: colors.muted,
    textAlign: "center",
  },
  // Regular and muted: on an old meal the comment is background, not news.
  commentText: {
    fontSize: fontSizes.body,
    color: colors.muted,
    textAlign: "center",
  },

  // Weekly Meals
  weekBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingBottom: 6,
  },
  weekNav: { flexDirection: "row", alignItems: "center", gap: 14 },
  weekArrow: {
    width: WEEK_BUTTON,
    height: WEEK_BUTTON,
    borderRadius: WEEK_BUTTON / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.aiBubble,
  },
  weekButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: WEEK_BUTTON,
    borderRadius: WEEK_BUTTON / 2,
    paddingHorizontal: 12,
    backgroundColor: colors.aiBubble,
  },
  weekBarText: {
    fontSize: fontSizes.button,
    fontWeight: "700",
    color: colors.text,
  },
  weekRow: { flexDirection: "row", gap: 4, paddingHorizontal: 6 },
  weekHeader: {
    flex: 1,
    paddingHorizontal: 4,
    paddingVertical: 5,
    borderRadius: 8,
    marginBottom: 4,
  },
  weekSmall: { fontSize: fontSizes.tiny, color: colors.muted },
  weekError: {
    fontSize: fontSizes.small,
    color: colors.error,
    textAlign: "center",
  },
  // Fills the screen, so a quiet week's columns still reach its bottom.
  weekContent: { flexGrow: 1, paddingBottom: 6 },
  weekList: { flexGrow: 1 },
  weekColumn: { flex: 1, borderRadius: 8 },
  weekStack: { gap: 5, padding: 4 },
  openDay: { backgroundColor: colors.canvas },
  completedDay: { backgroundColor: colors.completedDay },
  futureDay: { backgroundColor: colors.futureDay, opacity: 0.6 },
  mealChip: {
    justifyContent: "center",
    padding: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  placedChip: {
    position: "absolute",
    left: 3,
    right: 3,
    paddingVertical: 0,
  },
  mealChipName: {
    fontSize: fontSizes.small,
    fontWeight: "600",
    color: colors.text,
  },
  mealChipTime: {
    fontSize: fontSizes.tiny,
    fontWeight: "600",
    color: colors.primary,
  },
  weekHour: {
    position: "absolute",
    left: 6,
    fontSize: fontSizes.tiny,
    color: colors.muted,
  },
  weekLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
