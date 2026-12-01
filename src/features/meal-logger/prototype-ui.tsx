// PROTOTYPE, throwaway: small pieces the variants share.
import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";

import type { Chip } from "./prototype-thread";

export const GREEN = "#2e9d5b";
export const SOFT_GREEN = "#effaf3";

export function ChipPill({
  chip,
  onToggle,
}: {
  chip: Chip;
  onToggle?: () => void;
}) {
  const isGuess = chip.kind === "guess";
  const canDrop = isGuess && !chip.locked && onToggle;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={chip.label}
      disabled={!canDrop}
      onPress={onToggle}
      style={[
        ui.chip,
        isGuess && !chip.locked && ui.guessChip,
        chip.dropped && ui.droppedChip,
      ]}
    >
      <Text style={[ui.chipText, chip.dropped && ui.droppedText]}>
        {chip.label}
        {canDrop ? (chip.dropped ? "  ↺" : "  ×") : ""}
      </Text>
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  kind = "primary",
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  kind?: "primary" | "secondary" | "link";
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[
        kind === "primary" && ui.primary,
        kind === "secondary" && ui.secondary,
        kind === "link" && ui.link,
        disabled && ui.dimmed,
      ]}
    >
      <Text
        style={
          kind === "primary"
            ? ui.primaryText
            : kind === "secondary"
              ? ui.secondaryText
              : ui.linkText
        }
      >
        {label}
      </Text>
    </Pressable>
  );
}

// The mic fills in a canned sentence: voice comes in slice 6.
export function Composer({
  placeholder,
  sample,
  onSend,
  disabled = false,
}: {
  placeholder: string;
  sample: string;
  onSend: (text: string) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  function send(words: string) {
    onSend(words);
    setText("");
  }
  const hasText = text.trim() !== "";
  return (
    <View style={[ui.composer, disabled && ui.dimmed]}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        editable={!disabled}
        multiline
        style={ui.composerInput}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hasText ? "Send" : "Speak"}
        disabled={disabled}
        onPress={() => send(hasText ? text : sample)}
        style={ui.roundButton}
      >
        <Text style={ui.roundText}>{hasText ? "↑" : "🎤"}</Text>
      </Pressable>
    </View>
  );
}

export function WaveDots({
  size = 12,
  gap = 10,
  lift = 8,
  color = colors.muted,
}: {
  size?: number;
  gap?: number;
  lift?: number;
  color?: string;
}) {
  const [values] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));

  useEffect(() => {
    const STEP = 160;
    const loops = values.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * STEP),
          Animated.timing(v, {
            toValue: 1,
            duration: 320,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(v, {
            toValue: 0,
            duration: 320,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.delay((2 - i) * STEP),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [values]);

  return (
    <View style={[ui.dots, { gap, paddingTop: lift }]}>
      {values.map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
            transform: [
              {
                translateY: v.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -lift],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

const SPARK_COUNT = 10;

export function Sparks({ radius = 90 }: { radius?: number }) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress]);

  return (
    <View pointerEvents="none" style={ui.sparks}>
      {Array.from({ length: SPARK_COUNT }, (_, i) => {
        const angle = (i / SPARK_COUNT) * Math.PI * 2;
        const far = radius * (i % 2 === 0 ? 1 : 0.7);
        return (
          <Animated.Text
            key={i}
            style={[
              ui.spark,
              {
                opacity: progress.interpolate({
                  inputRange: [0, 0.15, 1],
                  outputRange: [0, 1, 0],
                }),
                transform: [
                  {
                    translateX: progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, Math.cos(angle) * far * 1.6],
                    }),
                  },
                  {
                    translateY: progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, Math.sin(angle) * far * 0.6],
                    }),
                  },
                ],
              },
            ]}
          >
            ✦
          </Animated.Text>
        );
      })}
    </View>
  );
}

export const ui = StyleSheet.create({
  dimmed: { opacity: 0.4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.background,
  },
  guessChip: { borderStyle: "dashed" },
  droppedChip: { borderColor: colors.border },
  chipText: { fontSize: fontSizes.body, color: colors.primary },
  droppedText: { color: colors.readOnly, textDecorationLine: "line-through" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  primary: {
    height: 52,
    borderRadius: 12,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  primaryText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.onPrimary,
  },
  secondary: {
    height: 52,
    borderRadius: 12,
    paddingHorizontal: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  secondaryText: {
    fontSize: fontSizes.button,
    fontWeight: "600",
    color: colors.text,
  },
  link: { paddingVertical: 8, alignItems: "center" },
  linkText: {
    fontSize: fontSizes.body,
    color: colors.muted,
    textDecorationLine: "underline",
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  roundText: { fontSize: 18, color: colors.onPrimary },
  dots: { flexDirection: "row", alignItems: "center" },
  sparks: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  spark: { position: "absolute", fontSize: 18, color: GREEN },
  muted: { fontSize: fontSizes.body, color: colors.muted },
  small: { fontSize: fontSizes.small, color: colors.muted },
  title: { fontSize: fontSizes.title, fontWeight: "600", color: colors.text },
  body: { fontSize: fontSizes.body, color: colors.text },
  big: { fontSize: 36, fontWeight: "700", color: colors.text },
});
