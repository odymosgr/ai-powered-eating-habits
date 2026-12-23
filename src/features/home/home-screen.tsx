import { type Href, router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Dialog, type DialogContent } from "@/components/ui/dialog";
import { Icon, type IconName } from "@/components/ui/icon";
import { colors } from "@/components/ui/theme";
import { addDays, useToday } from "@/lib/days";

import { DayTile } from "./components/day-tile";
import { styles } from "./styles";

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const today = useToday();
  const [dialog, setDialog] = useState<DialogContent | null>(null);

  return (
    <View style={styles.screen}>
      {/* The header keeps the top clear. */}
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom: insets.bottom + 16,
            paddingLeft: insets.left + 16,
            paddingRight: insets.right + 16,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Log a meal"
          onPress={() => router.push("/meal-logger")}
          style={({ pressed }) => [styles.logButton, pressed && styles.pressed]}
        >
          <View style={styles.micCircle}>
            <Icon name="mic" color={colors.onPrimary} size={26} />
          </View>
          <Text style={styles.logText}>Log a meal</Text>
        </Pressable>
        <View style={styles.row}>
          <RoomButton icon="plate" label="Meal Room" href="/meal-room" />
          <RoomButton icon="scale" label="Weight Room" href="/weight-room" />
        </View>
        <View style={styles.row}>
          <DayTile
            label="Yesterday"
            day={addDays(today, -1)}
            today={today}
            showDialog={setDialog}
          />
          <DayTile
            label="Today"
            day={today}
            today={today}
            showDialog={setDialog}
          />
        </View>
      </ScrollView>
      <Dialog content={dialog} onClose={() => setDialog(null)} />
    </View>
  );
}

function RoomButton({
  icon,
  label,
  href,
}: {
  icon: IconName;
  label: string;
  href: Href;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push(href)}
      style={({ pressed }) => [styles.roomButton, pressed && styles.pressed]}
    >
      <Icon name={icon} size={28} />
      <Text style={styles.roomText}>{label}</Text>
    </Pressable>
  );
}
