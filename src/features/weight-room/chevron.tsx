import Svg, { Polyline } from "react-native-svg";

import { colors } from "@/components/ui/theme";

/** A fat "›" or "‹" `size` tall, drawn as a hollow outline with fully rounded ends and bend. */
export function Chevron({
  direction,
  size,
  outline = 2,
  color = colors.muted,
}: {
  direction: "left" | "right";
  size: number;
  outline?: number;
  color?: string;
}) {
  const thickness = size * 0.28;
  const width = size * 0.55;
  const x = (value: number) => (direction === "left" ? width - value : value);
  const points = `${x(0)},0 ${x(width)},${size / 2} ${x(0)},${size}`;
  // A hollow stroke: a fat round-capped line, then a thinner one in the background colour over it.
  const pad = thickness / 2;

  return (
    <Svg
      width={width + thickness}
      height={size + thickness}
      viewBox={`${-pad} ${-pad} ${width + thickness} ${size + thickness}`}
    >
      {[
        { stroke: color, strokeWidth: thickness },
        { stroke: colors.background, strokeWidth: thickness - 2 * outline },
      ].map((line) => (
        <Polyline
          key={line.stroke}
          points={points}
          fill="none"
          {...line}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
    </Svg>
  );
}

/** A "→" `width` wide, as a line with an open head. */
export function Arrow({
  width,
  color = colors.muted,
}: {
  width: number;
  color?: string;
}) {
  const height = width * 0.6;
  const middle = height / 2;
  const head = height / 2 - 1;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Polyline
        points={`1,${middle} ${width - 1},${middle}`}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      <Polyline
        points={`${width - 1 - head},${middle - head} ${width - 1},${middle} ${width - 1 - head},${middle + head}`}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
