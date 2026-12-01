// PROTOTYPE, throwaway: the result after Done. The dietitian's comment pops in
// under falling confetti and holds for a second. Then it drops to its place
// below the card, and halfway down the card grows from a dot, finishing a bit
// after the comment lands.
import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";

import type { Chip, FakeThread } from "./prototype-thread";
import { ChipPill, GREEN, SOFT_GREEN, ui } from "./prototype-ui";

const COMMENT_ALONE_MS = 1000;
const DROP_MS = 650;
const GROW_DELAY_MS = DROP_MS * 0.5;
const GROW_MS = DROP_MS * 0.65;
const GAP = 20;

export function ResultView({ thread }: { thread: FakeThread }) {
  const [cardHeight, setCardHeight] = useState(0);
  const [pop] = useState(() => new Animated.Value(0));
  const [drop] = useState(() => new Animated.Value(0));
  const [grow] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (cardHeight === 0) return;
    const anim = Animated.sequence([
      Animated.spring(pop, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.delay(COMMENT_ALONE_MS),
      Animated.parallel([
        Animated.timing(drop, {
          toValue: 1,
          duration: DROP_MS,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(GROW_DELAY_MS),
          Animated.timing(grow, {
            toValue: 1,
            duration: GROW_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [cardHeight, pop, drop, grow]);

  return (
    <View style={styles.screen}>
      <View style={styles.stack}>
        <Animated.View
          onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}
          style={{
            opacity: grow.interpolate({
              inputRange: [0, 0.15, 1],
              outputRange: [0, 1, 1],
            }),
            transform: [
              {
                scale: grow.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.02, 1],
                }),
              },
            ],
          }}
        >
          <MealCard thread={thread} />
        </Animated.View>
        <Animated.View
          style={[
            styles.comment,
            {
              opacity: pop.interpolate({
                inputRange: [0, 0.4, 1],
                outputRange: [0, 1, 1],
              }),
              transform: [
                {
                  translateY: drop.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-(cardHeight + GAP), 0],
                  }),
                },
                {
                  scale: pop.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.6, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <Text style={styles.commentText}>{thread.result.comment}</Text>
        </Animated.View>
      </View>
      <Confetti />
    </View>
  );
}

function MealCard({ thread }: { thread: FakeThread }) {
  const answerChips: Chip[] = thread.questions
    .filter((q) => q.answer)
    .map((q) => ({
      id: q.id,
      label: q.answer ?? "",
      kind: "stated",
      group: q.group,
      dropped: false,
      locked: true,
    }));
  const chips = [...thread.chips.filter((c) => !c.dropped), ...answerChips];
  const groups: Chip[][] = [];
  for (const chip of chips) {
    if (chip.group === "context") continue;
    const group = groups.find((g) => g[0].group === chip.group);
    if (group) group.push(chip);
    else groups.push([chip]);
  }
  const context = chips.filter((c) => c.group === "context");
  if (context.length > 0) groups.push(context);
  const r = thread.result;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{r.title}</Text>
      {groups.map((group) => (
        <View key={group[0].group} style={[styles.section, styles.chips]}>
          {group.map((c) => (
            <ChipPill key={c.id} chip={c} />
          ))}
        </View>
      ))}
      <View style={[styles.section, styles.numbers]}>
        <Text style={ui.big}>≈ {r.kcal} kcal</Text>
        <Text style={ui.body}>
          Protein {r.protein} g · Carbs {r.carbs} g · Fat {r.fat} g
        </Text>
        <Text style={ui.small}>Rough estimate</Text>
      </View>
    </View>
  );
}

const CONFETTI_COLORS = [
  GREEN,
  colors.primary,
  "#f5b700",
  "#ef5b5b",
  "#8e6cef",
  "#2bb3c0",
];
const PIECES = 36;
const CONFETTI_MS = 1300;

function Confetti() {
  const { width } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
  const [pieces] = useState(() =>
    Array.from({ length: PIECES }, (_, i) => ({
      x: ((i + Math.random()) / PIECES) * width,
      fall: 140 + Math.random() * 160,
      drift: (Math.random() - 0.5) * 60,
      spin: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 360),
      start: Math.random() * 0.25,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      long: Math.random() > 0.5,
    })),
  );

  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: CONFETTI_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [progress]);

  return (
    <View pointerEvents="none" style={styles.confetti}>
      {pieces.map((p, i) => {
        const range = [p.start, 1];
        return (
          <Animated.View
            key={i}
            style={[
              styles.piece,
              p.long && styles.longPiece,
              {
                left: p.x,
                backgroundColor: p.color,
                opacity: progress.interpolate({
                  inputRange: [0, p.start, p.start + 0.05, 0.75, 1],
                  outputRange: [0, 0, 1, 1, 0],
                }),
                transform: [
                  {
                    translateY: progress.interpolate({
                      inputRange: range,
                      outputRange: [-10, p.fall],
                      extrapolate: "clamp",
                    }),
                  },
                  {
                    translateX: progress.interpolate({
                      inputRange: range,
                      outputRange: [0, p.drift],
                      extrapolate: "clamp",
                    }),
                  },
                  {
                    rotate: progress.interpolate({
                      inputRange: range,
                      outputRange: ["0deg", `${p.spin}deg`],
                      extrapolate: "clamp",
                    }),
                  },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  stack: { gap: GAP },
  comment: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: GREEN,
    backgroundColor: SOFT_GREEN,
  },
  commentText: {
    fontSize: fontSizes.button,
    color: colors.text,
    textAlign: "center",
  },
  card: {
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.background,
    paddingHorizontal: 18,
  },
  title: {
    paddingVertical: 18,
    textAlign: "center",
    fontSize: 36,
    fontWeight: "700",
    color: colors.text,
  },
  section: {
    paddingVertical: 14,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  numbers: { alignItems: "center", gap: 4 },
  confetti: {
    position: "absolute",
    top: -16,
    left: -16,
    right: -16,
    height: 0,
    overflow: "visible",
  },
  piece: { position: "absolute", top: 0, width: 8, height: 8, borderRadius: 2 },
  longPiece: { width: 6, height: 12 },
});
