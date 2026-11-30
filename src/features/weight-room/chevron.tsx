import { View } from "react-native";

import { colors } from "@/components/ui/theme";

/**
 * A "›" or "‹" drawn `size` tall, with a line behind it of `shaftLength` for
 * an arrow. Drawn with Views: an SVG would need react-native-svg, a native
 * dependency that means rebuilding the dev client.
 */
export function Chevron({
  direction,
  size,
  strokeWidth = 2,
  shaftLength = 0,
  color = colors.muted,
}: {
  direction: "left" | "right";
  size: number;
  strokeWidth?: number;
  shaftLength?: number;
  color?: string;
}) {
  // A square with two borders, turned 45°, is the head; its diagonal is `size`.
  const side = size / Math.SQRT2;
  const width = shaftLength + size / 2;
  return (
    <View
      style={{
        width,
        height: size,
        transform: direction === "left" ? [{ scaleX: -1 }] : [],
      }}
    >
      {shaftLength > 0 ? (
        <View
          style={{
            position: "absolute",
            left: 0,
            top: (size - strokeWidth) / 2,
            width: width - strokeWidth,
            height: strokeWidth,
            backgroundColor: color,
          }}
        />
      ) : null}
      <View
        style={{
          position: "absolute",
          // Puts the head's tip on the right edge.
          left: width - size / 2 - side / 2,
          top: (size - side) / 2,
          width: side,
          height: side,
          borderTopWidth: strokeWidth,
          borderRightWidth: strokeWidth,
          borderColor: color,
          transform: [{ rotate: "45deg" }],
        }}
      />
    </View>
  );
}
