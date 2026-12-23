export const colors = {
  text: "#111111",
  muted: "#666666",
  readOnly: "#9e9e9e",
  placeholder: "#8a8a8a",
  border: "#d4d4d4",
  // The timeline: its hour lines, its axis, and the cards' outline, a touch
  // darker so a card reads on any day's colour.
  gridLine: "#ececec",
  axis: "#d0d0d0",
  cardOutline: "#c4c4c4",
  field: "#fafafa",
  background: "#ffffff",
  backdrop: "rgba(0, 0, 0, 0.3)",
  primary: "#2f6fed",
  fill: "#dce7fd",
  aiBubble: "#f1f3f7",
  canvas: "#f6f7fa",
  onPrimary: "#ffffff",
  // A soft circle on the app blue.
  onPrimaryFill: "rgba(255, 255, 255, 0.18)",
  error: "#c62828",
  errorOutline: "#f1c4c4",
  success: "#2e9d5b",
  successFill: "#effaf3",
  completedDay: "#e3f6e9",
  futureDay: "#eeeeee",
};

// Celebration pieces, e.g. the confetti after a meal is logged.
export const confettiColors = [
  colors.success,
  colors.primary,
  "#f5b700",
  "#ef5b5b",
  "#8e6cef",
  "#2bb3c0",
];

export const fontSizes = {
  // Weekly Meals only, where seven columns share the screen.
  tiny: 11,
  small: 12,
  body: 15,
  button: 17,
  title: 20,
  heading: 26,
  display: 36,
  icon: 18,
};
