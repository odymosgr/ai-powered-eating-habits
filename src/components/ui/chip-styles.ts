import { StyleSheet } from "react-native";

import { colors, fontSizes } from "./theme";

// The meal card's chips, and the Meal Logger's guesses drawn like them.
export const chipStyles = StyleSheet.create({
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
});
