import Svg, { Polyline } from "react-native-svg";

import { colors } from "@/components/ui/theme";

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
