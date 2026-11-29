import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";

import { startOfDay, useToday } from "@/lib/days";

import { useBodyweights } from "./api";
import { BodyweightSheet } from "./bodyweight-sheet";
import { weekCards, weekOf } from "./bodyweights";
import { styles } from "./styles";
import { TrendHeader } from "./trend-header";
import { WeekChart } from "./week-chart";
import { WeekPicker } from "./week-picker";

export function WeightRoomScreen() {
  const today = useToday();
  const { data, isError } = useBodyweights();
  // The day the sheet is open on, or null while it's closed.
  const [sheetDay, setSheetDay] = useState<string | null>(null);
  // The Monday of the week picked, or null for the current week.
  const [pickedMonday, setPickedMonday] = useState<string | null>(null);
  const week = weekOf(pickedMonday ?? today);

  // Bodyweights already on screen stay when a refetch fails, so the error
  // shows only when there is nothing to show instead.
  if (!data) {
    return (
      <View style={styles.content}>
        {isError ? (
          <Text style={styles.error}>{"Couldn't load your bodyweights."}</Text>
        ) : (
          <Text style={styles.muted}>Loading…</Text>
        )}
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.content}>
        <TrendHeader bodyweights={data} week={week} today={today} />
        <WeekChart
          bodyweights={data}
          week={week}
          today={today}
          onDayPress={setSheetDay}
        />
        <Text style={styles.muted}>
          {`${shortDate(week[0])} – ${shortDate(week[6])}`}
        </Text>
        <WeekPicker
          cards={weekCards(data, today)}
          selected={week[0]}
          onSelect={setPickedMonday}
        />
      </View>
      <View style={styles.bottomRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setSheetDay(today)}
          style={({ pressed }) => [styles.logButton, pressed && styles.dimmed]}
        >
          <Text style={styles.buttonText}>{"Log today's BW"}</Text>
        </Pressable>
      </View>
      <Modal
        visible={sheetDay !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetDay(null)}
      >
        {/* Mounted only while open, so the field starts from the day's current bodyweight. */}
        {sheetDay !== null ? (
          <BodyweightSheet
            day={sheetDay}
            bodyweights={data}
            onClose={() => setSheetDay(null)}
          />
        ) : null}
      </Modal>
    </View>
  );
}

function shortDate(day: string): string {
  return startOfDay(day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
