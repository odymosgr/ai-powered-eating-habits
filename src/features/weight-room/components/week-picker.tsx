import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { colors } from "@/components/ui/theme";
import type { Bodyweight } from "@/lib/data/bodyweight";
import { addDays } from "@/lib/days";

import { pickerCards, type WeekCard } from "../bodyweights";
import { styles } from "../styles";

export function WeekPicker({
  bodyweights,
  selected,
  first,
  current,
  onSelect,
}: {
  bodyweights: Bodyweight[];
  selected: string;
  first: string;
  current: string;
  onSelect: (monday: string) => void;
}) {
  const cards = pickerCards(bodyweights, selected, first, current);

  return (
    <View style={styles.picker}>
      <Arrow
        label="Previous week"
        icon="chevronLeft"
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
        icon="chevronRight"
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
  icon,
  disabled,
  onPress,
}: {
  label: string;
  icon: "chevronLeft" | "chevronRight";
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
      style={({ pressed }) => [styles.arrow, pressed && styles.dimmed]}
    >
      <Icon
        name={icon}
        size={28}
        color={disabled ? colors.border : colors.text}
      />
    </Pressable>
  );
}
