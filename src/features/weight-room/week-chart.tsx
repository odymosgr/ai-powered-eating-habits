import { Pressable, Text, View } from "react-native";

import type { Bodyweight } from "@/lib/data/bodyweight";
import { longDate, startOfDay } from "@/lib/days";

import {
  bodyweightOn,
  isEditable,
  weightWindow,
  weightsOn,
} from "./bodyweights";
import { BAR_BASE, styles } from "./styles";

export function WeekChart({
  bodyweights,
  week,
  today,
  onDayPress,
}: {
  bodyweights: Bodyweight[];
  week: string[];
  today: string;
  onDayPress: (day: string) => void;
}) {
  const range = weightWindow(weightsOn(bodyweights, week));

  return (
    <View style={styles.chart}>
      {range ? (
        <View style={styles.axis}>
          <View style={styles.axisRange}>
            <Text style={[styles.axisLabel, styles.axisTop]}>
              {`${range.top} kg`}
            </Text>
            {/* At the top of the base, where the window starts. */}
            <Text style={[styles.axisLabel, styles.axisBottom]}>
              {`${range.bottom} kg`}
            </Text>
          </View>
        </View>
      ) : null}
      {week.map((day) => {
        const bodyweight = bodyweightOn(bodyweights, day);
        const editable = isEditable(day, today);
        const letter = (
          <Text style={editable ? styles.letter : styles.readOnlyLetter}>
            {startOfDay(day).toLocaleDateString("en-US", { weekday: "narrow" })}
          </Text>
        );
        if (day > today) {
          return (
            <View key={day} style={styles.column}>
              <View style={styles.plot} />
              {letter}
            </View>
          );
        }
        const plot = (
          <View style={styles.plot}>
            {bodyweight === null || !range ? (
              <Text style={styles.missing}>?</Text>
            ) : (
              <View
                testID="bar"
                style={[
                  styles.bar,
                  {
                    height: `${BAR_BASE + ((100 - BAR_BASE) * (bodyweight - range.bottom)) / (range.top - range.bottom)}%`,
                  },
                ]}
              >
                {/* Above the bar, in the plot's top padding when the bar is full height. */}
                <Text style={styles.barLabel}>{String(bodyweight)}</Text>
              </View>
            )}
          </View>
        );
        const label = `${longDate(day)}, ${bodyweight === null ? "no bodyweight" : `${bodyweight} kg`}`;
        return editable ? (
          <Pressable
            key={day}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => onDayPress(day)}
            style={({ pressed }) => [styles.column, pressed && styles.dimmed]}
          >
            {plot}
            {letter}
          </Pressable>
        ) : (
          <View key={day} accessibilityLabel={label} style={styles.column}>
            {plot}
            {letter}
          </View>
        );
      })}
    </View>
  );
}
