import { useEffect, useState } from "react";
import { Animated, Easing, View } from "react-native";

import { DOT_LIFT, styles } from "../styles";

// Each dot starts a step after the one before it, so they rise in a wave.
const STEP_MS = 160;
const RISE_MS = 320;

export function WaveDots({ color }: { color?: string }) {
  const [heights] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));

  useEffect(() => {
    const rise = (height: Animated.Value, toValue: number) =>
      Animated.timing(height, {
        toValue,
        duration: RISE_MS,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      });
    const loops = heights.map((height, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * STEP_MS),
          rise(height, 1),
          rise(height, 0),
          Animated.delay((heights.length - 1 - i) * STEP_MS),
        ]),
      ),
    );
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [heights]);

  return (
    <View style={styles.dots}>
      {heights.map((height, i) => (
        <Animated.View
          key={i}
          style={[
            styles.dot,
            color !== undefined && { backgroundColor: color },
            {
              transform: [
                {
                  translateY: height.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -DOT_LIFT],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}
