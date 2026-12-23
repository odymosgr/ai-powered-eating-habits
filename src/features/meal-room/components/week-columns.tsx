import { router } from "expo-router";
import { Pressable, Text, useWindowDimensions, View } from "react-native";

import type { DayMeal } from "@/lib/data/meal-room";

import { clockTime, timeLabel } from "../format";
import { styles } from "../styles";
import { layoutWeekGrid } from "../week-grid-layout";
import type { WeekDay } from "../weekly-meals-screen";

// The hour labels' width with Timegrid on.
export const HOUR_COLUMN = 44;
const CHIP_HEIGHT = 40;
const GRID_TOP = 12;

// The week's meals under their day headers: listed, or with Timegrid each at
// its time on one grid.
export function WeekColumns({
  days,
  mealsByDay,
  hasTimegrid,
}: {
  days: WeekDay[];
  // One list per day, in time order.
  mealsByDay: DayMeal[][];
  hasTimegrid: boolean;
}) {
  // Chips on the grid have a set height, which must fit the phone's text size.
  const textScale = Math.max(1, useWindowDimensions().fontScale);

  if (!hasTimegrid) {
    return (
      <View style={[styles.weekRow, styles.weekList]}>
        {days.map(({ day, state }, i) => (
          <View
            key={day}
            testID="column"
            style={[styles.weekColumn, styles.weekStack, styles[`${state}Day`]]}
          >
            {mealsByDay[i].map((meal) => (
              <MealChip key={meal.id} meal={meal} />
            ))}
          </View>
        ))}
      </View>
    );
  }

  const chipHeight = CHIP_HEIGHT * textScale;
  const { lines, tops, height } = layoutWeekGrid(mealsByDay, {
    chipHeight,
    top: GRID_TOP * textScale,
  });

  return (
    <View style={[styles.weekRow, { height, paddingLeft: HOUR_COLUMN }]}>
      {lines.map(({ minute, y }) => (
        <Text
          key={minute}
          // Centred on its line.
          style={[styles.weekHour, { top: y - 7 * textScale }]}
        >
          {clockTime(minute)}
        </Text>
      ))}
      {days.map(({ day, state }, i) => (
        <View
          key={day}
          testID="column"
          style={[styles.weekColumn, styles[`${state}Day`]]}
        >
          {/* Over the day's colour, under its meals. */}
          {lines.map(({ minute, y }) => (
            <View key={minute} style={[styles.weekLine, { top: y }]} />
          ))}
          {mealsByDay[i].map((meal, j) => (
            <MealChip
              key={meal.id}
              meal={meal}
              place={{ top: tops[i][j], height: chipHeight }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// A meal's name and time. Opens its Meal details view.
function MealChip({
  meal,
  place,
}: {
  meal: DayMeal;
  // On the grid only.
  place?: { top: number; height: number };
}) {
  const time = timeLabel(meal);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${meal.name}, ${time}`}
      onPress={() =>
        router.push({ pathname: "/meal-details", params: { id: meal.id } })
      }
      style={({ pressed }) => [
        styles.mealChip,
        place && [styles.placedChip, place],
        pressed && styles.pressed,
      ]}
    >
      <Text numberOfLines={place ? 1 : undefined} style={styles.mealChipName}>
        {meal.name}
      </Text>
      <Text numberOfLines={1} style={styles.mealChipTime}>
        {time}
      </Text>
    </Pressable>
  );
}
