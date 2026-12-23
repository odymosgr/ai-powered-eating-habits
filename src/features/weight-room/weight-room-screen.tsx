import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Modal, Text, View } from "react-native";

import { dayFromParam, useToday, weekOf } from "@/lib/days";
import { useBodyweights, useSignUpDay } from "@/lib/queries";

import { BodyweightSheet } from "./components/bodyweight-sheet";
import { pickerRange } from "./bodyweights";
import { LogButton } from "./components/log-button";
import { styles } from "./styles";
import { TrendHeader } from "./components/trend-header";
import { WeekChart } from "./components/week-chart";
import { WeekPicker } from "./components/week-picker";

export function WeightRoomScreen() {
  // Opened from a day, it starts on that day's week.
  const { day } = useLocalSearchParams<{ day?: string }>();
  const today = useToday();
  const { data, isError } = useBodyweights();
  const signUp = useSignUpDay();
  const [sheetDay, setSheetDay] = useState<string | null>(null);
  const [pickedMonday, setPickedMonday] = useState<string | null>(null);

  // Bodyweights already on screen stay when a refetch fails, so the error
  // shows only when there is nothing to show instead.
  if (!data || signUp.isPending) {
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

  const { first, current } = pickerRange(signUp.data ?? today, today);
  const week = weekOf(pickedMonday ?? dayFromParam(day, first, today));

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
        <WeekPicker
          bodyweights={data}
          selected={week[0]}
          first={first}
          current={current}
          onSelect={setPickedMonday}
        />
        <View style={styles.logRow}>
          <LogButton onPress={() => setSheetDay(today)} />
        </View>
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
