import Svg, { Polygon } from "react-native-svg";

import { colors } from "@/components/ui/theme";

/** A fat "›" or "‹" `size` tall, drawn as a hollow outline with round corners. */
export function Chevron({
  direction,
  size,
  strokeWidth = 2,
  color = colors.muted,
}: {
  direction: "left" | "right";
  size: number;
  strokeWidth?: number;
  color?: string;
}) {
  const width = size * 0.6;
  const thickness = width * 0.45;
  const middle = size / 2;
  // The outline's corners, pointing right; mirrored for left.
  const corners = [
    [0, 0],
    [thickness, 0],
    [width, middle],
    [thickness, size],
    [0, size],
    [width - thickness, middle],
  ];
  const points = corners
    .map(([x, y]) => `${direction === "left" ? width - x : x},${y}`)
    .join(" ");
  // Room around the shape, so the stroke isn't clipped.
  const pad = strokeWidth / 2;

  return (
    <Svg
      width={width + strokeWidth}
      height={size + strokeWidth}
      viewBox={`${-pad} ${-pad} ${width + strokeWidth} ${size + strokeWidth}`}
    >
      <Polygon
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}
