import type { ReactNode } from "react";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { colors } from "./theme";

export type IconName =
  | "mic"
  | "plate"
  | "scale"
  | "calendar"
  | "check"
  | "pencil"
  | "chevronLeft"
  | "chevronRight"
  | "back";

// Drawn in a box 24 high. The plate needs room beside its fork and knife, so
// its box is wider.
const BOX = 24;
const PLATE_BOX_WIDTH = 30;

// The app's icons, one per meaning (CODING_STANDARDS.md, UI). They're silent to
// screen readers: the button or text beside an icon names it.
export function Icon({
  name,
  size = 22,
  color = colors.text,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const boxWidth = name === "plate" ? PLATE_BOX_WIDTH : BOX;
  return (
    <Svg
      width={(size * boxWidth) / BOX}
      height={size}
      viewBox={`0 0 ${boxWidth} ${BOX}`}
    >
      {drawing(name, color)}
    </Svg>
  );
}

function drawing(name: IconName, color: string): ReactNode {
  const stroke = {
    fill: "none",
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;

  switch (name) {
    case "mic":
      return (
        <>
          <Rect x={8.5} y={2.5} width={7} height={12} rx={3.5} fill={color} />
          <Path
            d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"
            {...stroke}
            strokeWidth={2.2}
          />
        </>
      );
    case "plate":
      return (
        <>
          <Circle cx={15.5} cy={12} r={6.5} {...stroke} />
          <Path
            d="M2 3v5a2 2 0 0 0 2 2v11M4 3v4M6 3v5a2 2 0 0 1-2 2M28 3c-1.5 1-2 3-2 6h2v12"
            {...stroke}
          />
        </>
      );
    case "scale":
      return (
        <>
          <Rect x={3.5} y={3.5} width={17} height={17} rx={4} {...stroke} />
          <Path d="M7 10.5a5.5 5.5 0 0 1 10 0M12 13.5l2.6-5.2" {...stroke} />
        </>
      );
    case "calendar":
      return (
        <>
          <Rect x={3.5} y={5} width={17} height={15.5} rx={3} {...stroke} />
          <Path d="M3.5 10h17M8 3v4M16 3v4" {...stroke} />
        </>
      );
    case "check":
      return <Path d="M5 12.5l4.5 4.5L19 7.5" {...stroke} strokeWidth={2.6} />;
    case "pencil":
      return <Path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" {...stroke} />;
    case "chevronLeft":
    case "back":
      return <Path d="M15 5l-7 7 7 7" {...stroke} strokeWidth={2.4} />;
    case "chevronRight":
      return <Path d="M9 5l7 7-7 7" {...stroke} strokeWidth={2.4} />;
  }
}
