import { StyleSheet } from "react-native";

import { colors } from "./theme";

// The green box around a dietitian's comment.
export const commentStyles = StyleSheet.create({
  comment: {
    // 12 at the sides keeps each bold comment line whole on a 360-wide phone.
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.success,
    backgroundColor: colors.successFill,
  },
});
