import { router } from "expo-router";
import { Pressable, Switch, Text, View } from "react-native";

import { ChevronButton } from "@/components/ui/chevron-button";
import { Icon } from "@/components/ui/icon";
import { colors } from "@/components/ui/theme";
import { addDays } from "@/lib/days";

import { shortMonthDay } from "../format";
import { styles } from "../styles";

// The way back, the week between its arrows, and the Timegrid switch.
export function WeekTopBar({
  week,
  oldest,
  today,
  timegrid,
}: {
  week: string[];
  oldest: string;
  today: string;
  timegrid: { isOn: boolean; toggle: () => void };
}) {
  const [monday, sunday] = [week[0], week[6]];
  const show = (day: string) => router.setParams({ week: day });

  return (
    <View style={styles.weekBar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => router.back()}
        style={({ pressed }) => [styles.weekButton, pressed && styles.pressed]}
      >
        <Icon name="back" size={20} />
        <Text style={styles.weekBarText}>Back</Text>
      </Pressable>
      <View style={styles.weekNav}>
        <ChevronButton
          style={styles.weekArrow}
          label="Previous week"
          direction="left"
          disabled={monday <= oldest}
          onPress={() => show(addDays(monday, -7))}
        />
        <Text accessibilityRole="header" style={styles.weekBarText}>
          {`${shortMonthDay(monday)} – ${shortMonthDay(sunday)}`}
        </Text>
        <ChevronButton
          style={styles.weekArrow}
          label="Next week"
          direction="right"
          disabled={sunday >= today}
          onPress={() => show(addDays(monday, 7))}
        />
      </View>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel="Timegrid"
        accessibilityState={{ checked: timegrid.isOn }}
        onPress={timegrid.toggle}
        style={({ pressed }) => [styles.weekButton, pressed && styles.pressed]}
      >
        <Text style={styles.weekBarText}>Timegrid</Text>
        {/* Only shows the state: the whole button is the switch. */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Switch
            value={timegrid.isOn}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor={colors.background}
          />
        </View>
      </Pressable>
    </View>
  );
}
