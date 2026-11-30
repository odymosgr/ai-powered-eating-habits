import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Pressable, Text } from "react-native";

import { styles } from "./styles";

/** "Log today's BW", floating slowly up and down unless the phone asks for reduced motion. */
export function LogButton({ onPress }: { onPress: () => void }) {
  // In state, not a ref: the React Compiler forbids reading refs in render.
  const [offset] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const float = Animated.loop(
      Animated.sequence(
        [-4, 0].map((toValue) =>
          Animated.timing(offset, {
            toValue,
            duration: 1600,
            useNativeDriver: true,
          }),
        ),
      ),
    );
    let isCancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduceMotion) => {
      if (!reduceMotion && !isCancelled) float.start();
    });
    return () => {
      isCancelled = true;
      float.stop();
    };
  }, [offset]);

  return (
    <Animated.View style={{ transform: [{ translateY: offset }] }}>
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.logButton, pressed && styles.dimmed]}
      >
        <Text style={styles.buttonText}>{"Log today's BW"}</Text>
      </Pressable>
    </Animated.View>
  );
}
