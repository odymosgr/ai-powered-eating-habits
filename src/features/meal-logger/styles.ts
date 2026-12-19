import { StyleSheet } from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";

const ROUND_BUTTON = 44;
const DOT = 8;
export const DOT_LIFT = 5;
// Between the meal card and the comment below it.
export const RESULT_GAP = 20;

export const styles = StyleSheet.create({
  // Shared
  small: { fontSize: fontSizes.small, color: colors.muted },
  muted: { fontSize: fontSizes.body, color: colors.muted },
  body: { fontSize: fontSizes.body, color: colors.text },
  error: { fontSize: fontSizes.body, color: colors.error },
  dimmed: { opacity: 0.4 },
  message: { padding: 24 },

  // Screen
  screen: { flex: 1, backgroundColor: colors.background },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    minHeight: 40,
  },
  startOver: {
    fontSize: fontSizes.small,
    fontWeight: "600",
    color: colors.primary,
  },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  emptyTitle: {
    fontSize: fontSizes.heading,
    fontWeight: "700",
    color: colors.text,
  },

  // Thread
  thread: { padding: 16, gap: 12, paddingBottom: 24 },
  aiBubble: {
    alignSelf: "flex-start",
    maxWidth: "90%",
    gap: 10,
    padding: 14,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    backgroundColor: colors.aiBubble,
  },
  userBubble: {
    alignSelf: "flex-end",
    maxWidth: "80%",
    padding: 12,
    borderRadius: 16,
    borderTopRightRadius: 4,
    backgroundColor: colors.primary,
  },
  userText: { fontSize: fontSizes.body, color: colors.onPrimary },
  skippedBubble: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  skippedText: { color: colors.muted, fontStyle: "italic" },
  dots: {
    flexDirection: "row",
    alignItems: "center",
    gap: DOT,
    paddingHorizontal: 8,
    paddingTop: DOT_LIFT + 4,
    paddingBottom: 4,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: colors.muted,
  },
  sendError: { paddingHorizontal: 16, paddingBottom: 8 },

  // Input row
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  field: {
    flex: 1,
    minHeight: ROUND_BUTTON,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: ROUND_BUTTON / 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  roundButton: {
    width: ROUND_BUTTON,
    height: ROUND_BUTTON,
    borderRadius: ROUND_BUTTON / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },

  // Buttons
  primaryButton: {
    height: 52,
    borderRadius: 12,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  // Retry after a failed parse: blue outline, blue text.
  secondaryButton: {
    alignSelf: "flex-start",
    height: 40,
    borderRadius: 12,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  secondaryButtonText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.primary,
  },
  // Done while the log is finalized: soft blue, with blue dots.
  primaryButtonBusy: { backgroundColor: colors.fill },
  primaryButtonText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.onPrimary,
  },

  // Questions
  answer: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  answerText: {
    fontSize: fontSizes.body,
    fontWeight: "600",
    color: colors.primary,
  },
  skip: { alignSelf: "flex-end", paddingVertical: 6, paddingLeft: 24 },
  skipText: {
    fontSize: fontSizes.body,
    fontWeight: "600",
    color: colors.muted,
  },

  // Result
  result: { flex: 1, backgroundColor: colors.canvas },
  resultContent: { padding: 16, gap: RESULT_GAP },
  card: {
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.background,
    paddingHorizontal: 18,
  },
  // The meal's name, at the calories' size.
  mealName: {
    paddingVertical: 18,
    textAlign: "center",
    fontSize: fontSizes.display,
    fontWeight: "700",
    color: colors.text,
  },
  section: {
    paddingVertical: 14,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1.5,
    // Set, not left to the default: Android keeps a dashed border once the
    // dashed style is removed, as when a guess is kept.
    borderStyle: "solid",
    borderColor: colors.primary,
    backgroundColor: colors.background,
  },
  chipText: { fontSize: fontSizes.body, color: colors.primary },
  guessChip: { borderStyle: "dashed" },
  droppedChip: { borderColor: colors.border },
  droppedChipText: {
    color: colors.readOnly,
    textDecorationLine: "line-through",
  },
  totals: { alignItems: "center", gap: 4 },
  kcal: {
    fontSize: fontSizes.display,
    fontWeight: "700",
    color: colors.text,
  },
  comment: {
    // 12 at the sides keeps each bold comment line whole on a 360-wide phone.
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.success,
    backgroundColor: colors.successFill,
  },
  commentText: {
    fontSize: fontSizes.body,
    fontWeight: "700",
    color: colors.text,
    textAlign: "center",
  },
  success: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  successText: {
    fontSize: fontSizes.heading,
    fontWeight: "700",
    color: colors.success,
  },
  confetti: { position: "absolute", top: 0, left: 0, right: 0 },
  confettiPiece: {
    position: "absolute",
    top: 0,
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  confettiLongPiece: { width: 6, height: 12 },
  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
});
