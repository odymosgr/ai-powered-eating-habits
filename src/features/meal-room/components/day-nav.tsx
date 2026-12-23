import { router } from "expo-router";
import { Text, View } from "react-native";

import { ChevronButton } from "@/components/ui/chevron-button";
import { addDays, dayTitle } from "@/lib/days";

import { dayDate } from "../format";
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
      <ChevronButton
        style={styles.navArrow}
        label="Previous day"
        direction="left"
        disabled={day <= oldest}
        onPress={() => router.setParams({ day: addDays(day, -1) })}
      />
      <View style={styles.navDay}>
        <Text accessibilityRole="header" style={styles.dayTitle}>
          {dayTitle(day, today)}
        </Text>
        <Text style={styles.small}>{dayDate(day)}</Text>
      </View>
      <ChevronButton
        style={styles.navArrow}
        label="Next day"
        direction="right"
        disabled={day >= today}
        onPress={() => router.setParams({ day: addDays(day, 1) })}
      />
    </View>
  );
}
