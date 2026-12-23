import { useState } from "react";
import { View, Text } from "react-native";

import type { DayMeal } from "@/lib/data/meal-room";

import { clockTime, type MealTime } from "../format";
import { styles } from "../styles";
import { groupByMinute, layoutTimeline } from "../timeline-layout";
import { MealEventCard, UnfinishedCard } from "./timeline-cards";

export type TimelineEntry = MealTime & { meal: DayMeal | "unfinished" };

// A card's likely height, until it's measured.
const CARD_HEIGHT = 60;

// Cards beside a time axis, each group level with its dot (spec #38, Timeline
// layout). Needs at least one entry, in time order.
export function Timeline({ entries }: { entries: TimelineEntry[] }) {
  // Each group's height by its minute, measured once it's drawn.
  const [heights, setHeights] = useState<Record<number, number>>({});
  const groups = groupByMinute(entries);
  const heightOf = (group: (typeof groups)[number]) =>
    heights[group.minute] ?? CARD_HEIGHT * group.entries.length;
  const { centres, lines, height } = layoutTimeline(
    groups.map((group) => ({ minute: group.minute, height: heightOf(group) })),
  );
  const axisTop = lines[0].y;

  return (
    <View style={[styles.timeline, { height }]}>
      {lines.map(({ minute, y }) => (
        <View key={minute} style={[styles.gridLine, { top: y }]}>
          <Text style={styles.hour}>{clockTime(minute)}</Text>
        </View>
      ))}
      <View
        style={[
          styles.axis,
          { top: axisTop, height: lines.at(-1)!.y - axisTop },
        ]}
      />
      {groups.map((group, i) => (
        <View
          key={`dot-${group.minute}`}
          style={[styles.dot, { top: centres[i] }]}
        />
      ))}
      {groups.map((group, i) => (
        <View
          key={group.minute}
          onLayout={({ nativeEvent }) => {
            const measured = nativeEvent.layout.height;
            setHeights((known) =>
              known[group.minute] === measured
                ? known
                : { ...known, [group.minute]: measured },
            );
          }}
          style={[styles.group, { top: centres[i] - heightOf(group) / 2 }]}
        >
          {group.entries.map(({ meal, ...time }) =>
            meal === "unfinished" ? (
              <UnfinishedCard key="unfinished" time={time} />
            ) : (
              <MealEventCard key={meal.id} meal={meal} />
            ),
          )}
        </View>
      ))}
    </View>
  );
}
