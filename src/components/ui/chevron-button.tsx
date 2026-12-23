import { Pressable, type StyleProp, type ViewStyle } from "react-native";

import { Icon } from "./icon";
import { colors } from "./theme";

// The arrow to the day or week before or after.
export function ChevronButton({
  label,
  direction,
  disabled,
  onPress,
  style,
}: {
  label: string;
  direction: "left" | "right";
  disabled: boolean;
  onPress: () => void;
  // Its padding, to fit the row it's in.
  style: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [style, pressed && { opacity: 0.5 }]}
    >
      <Icon
        name={direction === "left" ? "chevronLeft" : "chevronRight"}
        size={28}
        color={disabled ? colors.border : colors.text}
      />
    </Pressable>
  );
}
