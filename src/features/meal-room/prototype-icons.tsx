// PROTOTYPE, throwaway: outline icons in a 24-unit box, like the Meal Logger's.
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { colors } from "@/components/ui/theme";

export type IconName =
  | "mic"
  | "plate"
  | "scale"
  | "calendar"
  | "check"
  | "pencil"
  | "back"
  | "left"
  | "right"
  | "clock"
  | "plus";

export function Icon({
  name,
  size = 22,
  color = colors.text,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  const stroke = {
    fill: "none",
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  return (
    // The plate needs room beside its fork and knife, so its box is wider.
    <Svg
      width={name === "plate" ? size * 1.25 : size}
      height={size}
      viewBox={name === "plate" ? "0 0 30 24" : "0 0 24 24"}
    >
      {name === "mic" ? (
        <>
          {/* The Meal Logger's speak icon (input-icons.tsx). */}
          <Rect x={8.5} y={2.5} width={7} height={12} rx={3.5} fill={color} />
          <Path
            d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7"
            {...stroke}
            strokeWidth={2.2}
          />
        </>
      ) : name === "plate" ? (
        <>
          <Circle cx={15.5} cy={12} r={6.5} {...stroke} />
          <Path
            d="M2 3v5a2 2 0 0 0 2 2v11M4 3v4M6 3v5a2 2 0 0 1-2 2M28 3c-1.5 1-2 3-2 6h2v12"
            {...stroke}
          />
        </>
      ) : name === "scale" ? (
        <>
          <Rect x={3.5} y={3.5} width={17} height={17} rx={4} {...stroke} />
          <Path d="M7 10.5a5.5 5.5 0 0 1 10 0M12 13.5l2.6-5.2" {...stroke} />
        </>
      ) : name === "calendar" ? (
        <>
          <Rect x={3.5} y={5} width={17} height={15.5} rx={3} {...stroke} />
          <Path d="M3.5 10h17M8 3v4M16 3v4" {...stroke} />
        </>
      ) : name === "check" ? (
        <Path d="M5 12.5l4.5 4.5L19 7.5" {...stroke} strokeWidth={2.6} />
      ) : name === "pencil" ? (
        <Path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" {...stroke} />
      ) : name === "back" || name === "left" ? (
        <Path d="M15 5l-7 7 7 7" {...stroke} strokeWidth={2.4} />
      ) : name === "right" ? (
        <Path d="M9 5l7 7-7 7" {...stroke} strokeWidth={2.4} />
      ) : name === "clock" ? (
        <>
          <Circle cx={12} cy={12} r={8.5} {...stroke} />
          <Path d="M12 7.5V12l3 2" {...stroke} />
        </>
      ) : (
        <Path d="M12 5v14M5 12h14" {...stroke} strokeWidth={2.4} />
      )}
    </Svg>
  );
}
