// PROTOTYPE, throwaway: round 3, the chosen chat (A1) on /meal-logger-prototype.
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "@/components/ui/theme";
import {
  PrototypeSwitcher,
  SWITCHER_SPACE,
} from "@/components/ui/prototype-switcher";

import { Chat, type ChatOptions } from "./prototype-chat";
import { useFakeThread } from "./prototype-thread";

const VARIANTS: { key: string; name: string; options: ChatOptions }[] = [
  { key: "A1", name: "Chat", options: { skip: "arrow", result: "swap-below" } },
];

export function MealLoggerPrototypeScreen() {
  const { variant = "A1" } = useLocalSearchParams<{ variant?: string }>();
  const thread = useFakeThread();
  const insets = useSafeAreaInsets();
  const root = useRef<React.ComponentRef<typeof View>>(null);
  const keyboardOverlap = useKeyboardOverlap(root);
  const current = VARIANTS.find((v) => v.key === variant) ?? VARIANTS[0];

  return (
    <View
      ref={root}
      style={[
        styles.screen,
        {
          paddingBottom: keyboardOverlap > 0 ? keyboardOverlap : insets.bottom,
        },
      ]}
    >
      <Chat key={current.key} thread={thread} options={current.options} />
      <PrototypeSwitcher
        variants={VARIANTS}
        current={current.key}
        state={`step: ${thread.step}`}
      />
    </View>
  );
}

// How far the keyboard reaches into this screen, measured rather than taken
// from the keyboard's height, since an edge-to-edge screen runs under the
// navigation bar.
function useKeyboardOverlap(
  root: React.RefObject<React.ComponentRef<typeof View> | null>,
): number {
  const [overlap, setOverlap] = useState(0);
  useEffect(() => {
    const [show, hide] =
      Platform.OS === "ios"
        ? (["keyboardWillShow", "keyboardWillHide"] as const)
        : (["keyboardDidShow", "keyboardDidHide"] as const);
    const subs = [
      Keyboard.addListener(show, (e) => {
        root.current?.measureInWindow((_x, y, _w, h) =>
          setOverlap(Math.max(0, y + h - e.endCoordinates.screenY)),
        );
      }),
      Keyboard.addListener(hide, () => setOverlap(0)),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [root]);
  return overlap;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingTop: SWITCHER_SPACE,
    backgroundColor: colors.background,
  },
});
