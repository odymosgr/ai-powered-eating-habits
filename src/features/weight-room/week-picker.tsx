import { useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  Text,
  View,
} from "react-native";

import type { WeekCard } from "./bodyweights";
import { CARD_GAP, CARD_WIDTH, styles } from "./styles";

export function WeekPicker({
  cards,
  selected,
  onSelect,
}: {
  cards: WeekCard[];
  selected: string;
  onSelect: (monday: string) => void;
}) {
  const scrollView = useRef<ScrollViewInstance>(null);
  const [viewportWidth, setViewportWidth] = useState(0);

  function select(index: number) {
    onSelect(cards[index].monday);
    // ScrollView clamps the offset, so the first and last cards stay at the ends.
    const x =
      index * (CARD_WIDTH + CARD_GAP) - (viewportWidth - CARD_WIDTH) / 2;
    scrollView.current?.scrollTo({ x: Math.max(0, x) });
  }

  return (
    <ScrollView
      ref={scrollView}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.picker}
      onLayout={(event) => setViewportWidth(event.nativeEvent.layout.width)}
      // Opens on the current week, the last card.
      onContentSizeChange={() =>
        scrollView.current?.scrollToEnd({ animated: false })
      }
    >
      {cards.map((card, index) => (
        <Pressable
          key={card.monday}
          accessibilityRole="button"
          accessibilityLabel={`${card.label}, ${card.daysWithBodyweight} of 7 days`}
          accessibilityState={{ selected: card.monday === selected }}
          onPress={() => select(index)}
          style={({ pressed }) => [
            styles.card,
            card.monday === selected && styles.selectedCard,
            pressed && styles.dimmed,
          ]}
        >
          <View
            testID="fill"
            style={[
              styles.fill,
              { height: `${(card.daysWithBodyweight / 7) * 100}%` },
            ]}
          />
          <Text style={styles.cardLabel}>{card.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
