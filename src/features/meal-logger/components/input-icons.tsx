import Svg, { Path, Rect } from "react-native-svg";

import { colors } from "@/components/ui/theme";

export type InputIconName = "speak" | "stop" | "send" | "retry";

const SIZE = 22;

// The round button's icons, drawn in a 24-unit box in the button's text
// colour, so they keep their contrast on any phone (an emoji's colours vary).
export function InputIcon({ icon }: { icon: InputIconName }) {
  const stroke = {
    fill: "none",
    stroke: colors.onPrimary,
    strokeWidth: 2.2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;

  return (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 24 24">
      {icon === "speak" ? (
        <>
          <Rect
            x={8.5}
            y={2.5}
            width={7}
            height={12}
            rx={3.5}
            fill={colors.onPrimary}
          />
          <Path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7" {...stroke} />
        </>
      ) : icon === "stop" ? (
        <Rect
          x={6}
          y={6}
          width={12}
          height={12}
          rx={2.5}
          fill={colors.onPrimary}
        />
      ) : icon === "send" ? (
        <Path d="M12 20V4M5 11l7-7 7 7" {...stroke} strokeWidth={2.6} />
      ) : (
        <Path d="M20 12a8 8 0 1 1-2.6-5.9M20 3.5v5h-5" {...stroke} />
      )}
    </Svg>
  );
}
