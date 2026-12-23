import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/ui/icon";
import { colors } from "@/components/ui/theme";
import { addDays } from "@/lib/days";

import { dayTitle, shortDate } from "../format";
import { styles } from "../styles";

// The day's name over its date, between the arrows to the days around it.
export function DayNav({
  day,
  oldest,
  today,
}: {
  day: string;
  oldest: string;
  today: string;
}) {
  return (
    <View style={styles.nav}>
      <Arrow
        label="Previous day"
        icon="chevronLeft"
        disabled={day <= oldest}
        onPress={() => router.setParams({ day: addDays(day, -1) })}
      />
      <View style={styles.navDay}>
        <Text accessibilityRole="header" style={styles.dayTitle}>
          {dayTitle(day, today)}
        </Text>
        <Text style={styles.small}>{shortDate(day)}</Text>
      </View>
      <Arrow
        label="Next day"
        icon="chevronRight"
        disabled={day >= today}
        onPress={() => router.setParams({ day: addDays(day, 1) })}
      />
    </View>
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
      style={({ pressed }) => [styles.navArrow, pressed && styles.pressed]}
    >
      <Icon
        name={icon}
        size={28}
        color={disabled ? colors.border : colors.text}
      />
    </Pressable>
  );
}
