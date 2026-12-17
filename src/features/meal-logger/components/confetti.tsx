import { useEffect, useState } from "react";
import { Animated, Easing, useWindowDimensions, View } from "react-native";

import { colors } from "@/components/ui/theme";

import { styles } from "../styles";

const COLORS = [
  colors.success,
  colors.primary,
  "#f5b700",
  "#ef5b5b",
  "#8e6cef",
  "#2bb3c0",
];
const PIECES = 36;
const FALL_MS = 1300;

// Screen-wide confetti falling from the top once, for the dietitian's comment.
export function Confetti() {
  const { width } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
  // Each piece gets its own path once, spread evenly across the width.
  const [pieces] = useState(() =>
    Array.from({ length: PIECES }, (_, i) => ({
      x: (i + Math.random()) / PIECES,
      fall: 140 + Math.random() * 160,
      drift: (Math.random() - 0.5) * 60,
      spin: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 360),
      start: Math.random() * 0.25,
      color: COLORS[i % COLORS.length],
      long: Math.random() > 0.5,
    })),
  );

  useEffect(() => {
    const fall = Animated.timing(progress, {
      toValue: 1,
      duration: FALL_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    fall.start();
    return () => fall.stop();
  }, [progress]);

  return (
    <View pointerEvents="none" style={styles.confetti}>
      {pieces.map((piece, i) => {
        // From the piece's own start to the end.
        const along = <T extends number | string>(outputRange: T[]) =>
          progress.interpolate<T>({
            inputRange: [piece.start, 1],
            outputRange,
            extrapolate: "clamp",
          });
        return (
          <Animated.View
            key={i}
            style={[
              styles.confettiPiece,
              piece.long && styles.confettiLongPiece,
              {
                left: piece.x * width,
                backgroundColor: piece.color,
                opacity: progress.interpolate({
                  inputRange: [0, piece.start, piece.start + 0.05, 0.75, 1],
                  outputRange: [0, 0, 1, 1, 0],
                }),
                transform: [
                  { translateY: along([-10, piece.fall]) },
                  { translateX: along([0, piece.drift]) },
                  { rotate: along(["0deg", `${piece.spin}deg`]) },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}
