import { Pressable, Text, View } from "react-native";

import type { Bodyweight } from "@/lib/data/bodyweight";
import { addDays } from "@/lib/days";

import { pickerCards, type WeekCard } from "./bodyweights";
import { Chevron } from "./chevron";
import { styles } from "./styles";

export function WeekPicker({
  bodyweights,
  selected,
  first,
  current,
  onSelect,
}: {
  bodyweights: Bodyweight[];
  /** The Monday of the week on screen. */
  selected: string;
  /** The Mondays of the first and last weeks the picker can select. */
  first: string;
  current: string;
  onSelect: (monday: string) => void;
}) {
  const cards = pickerCards(bodyweights, selected, first, current);

  return (
    <View style={styles.picker}>
      <Arrow
        label="Previous week"
        direction="left"
        disabled={selected <= first}
        onPress={() => onSelect(addDays(selected, -7))}
      />
      {cards.map((card) => (
        <Card
          key={card.monday}
          card={card}
          isSelected={card.monday === selected}
          onPress={() => onSelect(card.monday)}
        />
      ))}
      <Arrow
        label="Next week"
        direction="right"
        disabled={selected >= current}
        onPress={() => onSelect(addDays(selected, 7))}
      />
    </View>
  );
}

function Card({
  card,
  isSelected,
  onPress,
}: {
  card: WeekCard;
  isSelected: boolean;
  onPress: () => void;
}) {
  const name = `${card.label.month} ${card.label.week}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        card.isLocked
          ? `${name}, locked`
          : `${name}, ${card.daysWithBodyweight} of 7 days`
      }
      accessibilityState={{ selected: isSelected, disabled: card.isLocked }}
      disabled={card.isLocked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        isSelected && styles.selectedCard,
        card.isLocked && styles.lockedCard,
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
      <Text style={card.isLocked ? styles.lockedLabel : styles.cardLabel}>
        {card.label.month}
      </Text>
      <Text style={card.isLocked ? styles.lockedLabel : styles.cardLabel}>
        {card.label.week}
      </Text>
    </Pressable>
  );
}

function Arrow({
  label,
  direction,
  disabled,
  onPress,
}: {
  label: string;
  direction: "left" | "right";
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.arrow,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <Chevron direction={direction} size={28} strokeWidth={2.5} />
    </Pressable>
  );
}
