import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";

import type { Bodyweight } from "@/lib/data/bodyweight";
import { startOfDay } from "@/lib/days";

import { recentTrend, weekLabel, weeklyTrend } from "./bodyweights";
import { Chevron } from "./chevron";
import { styles } from "./styles";

export function TrendHeader({
  bodyweights,
  week,
  today,
}: {
  bodyweights: Bodyweight[];
  week: string[];
  today: string;
}) {
  const [isHelpOpen, setHelpOpen] = useState(false);
  const trend = trendText(bodyweights, week, today);
  const label = weekLabel(week[0]);

  return (
    <View style={styles.header}>
      <Text style={styles.weekTitle}>
        {`${startOfDay(week[0]).getFullYear()} ${label.month} ${label.week}`}
      </Text>
      <View style={styles.subtitles}>
        <Text style={styles.dates}>
          {`${shortDate(week[0])} – ${shortDate(week[6])}`}
        </Text>
        <View style={styles.trendColumn}>
          <View style={styles.trendRow}>
            <Text style={styles.trend}>
              {`${trend.name}: ${trend.percent ?? "N/A"}`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`About the ${trend.name.toLowerCase()}`}
              onPress={() => setHelpOpen(true)}
              style={({ pressed }) => [styles.help, pressed && styles.dimmed]}
            >
              <Text style={styles.helpText}>?</Text>
            </Pressable>
          </View>
          {trend.averages ? (
            <View
              accessible
              accessibilityLabel={`Averages: ${trend.averages.before}, then ${trend.averages.after}`}
              style={styles.averages}
            >
              <Text style={styles.trend}>{trend.averages.before}</Text>
              <Chevron direction="right" size={12} strokeWidth={1} />
              <Text style={styles.trend}>{trend.averages.after}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <Modal
        visible={isHelpOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHelpOpen(false)}
      >
        <View style={[styles.backdrop, styles.centered]}>
          <Pressable
            style={styles.backdropFill}
            onPress={() => setHelpOpen(false)}
          />
          <View style={styles.dialog}>
            <Text style={styles.sheetTitle}>{trend.name}</Text>
            <Text style={styles.reason}>{trend.meaning}</Text>
            <Text style={styles.reason}>{trend.requirement}</Text>
            {trend.naReason ? (
              <Text style={styles.reason}>{trend.naReason}</Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setHelpOpen(false)}
              style={({ pressed }) => [
                styles.button,
                styles.secondary,
                pressed && styles.dimmed,
              ]}
            >
              <Text style={styles.secondaryText}>Close</Text>
            </Pressable>
          </View>
        </View>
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

/** The trend the header shows; `percent` is null when it's N/A. */
type TrendText = {
  name: string;
  percent: string | null;
  /** Like "80 kg" and "78.8 kg"; null when it's N/A. */
  averages: { before: string; after: string } | null;
  meaning: string;
  requirement: string;
  /** Null when it isn't N/A. */
  naReason: string | null;
};

// The current week shows the recent trend; a past week its weekly trend (spec #1).
function trendText(
  bodyweights: Bodyweight[],
  week: string[],
  today: string,
): TrendText {
  const isCurrentWeek = week.includes(today);
  const trend = isCurrentWeek
    ? recentTrend(bodyweights, today)
    : weeklyTrend(bodyweights, week[0]);
  return {
    name: isCurrentWeek ? "Recent trend" : "Weekly trend",
    percent: trend.isNA ? null : formatPercent(trend.percent),
    averages: trend.isNA
      ? null
      : { before: formatKg(trend.before), after: formatKg(trend.average) },
    meaning: isCurrentWeek
      ? "The change of avg. bodyweight between the last and second-to-last 3 days"
      : "The change of avg. bodyweight between weeks",
    requirement: isCurrentWeek
      ? "Each 3-day period needs at least 2 entries"
      : "Each week needs at least 4 entries",
    naReason: !trend.isNA
      ? null
      : isCurrentWeek
        ? "N/A: each 3-day period needs at least 2 entries"
        : `N/A: ${shortWeeks(trend.isGroupShort, trend.isBeforeShort)} at least 4 entries`,
  };
}

function shortWeeks(isWeekShort: boolean, isPreviousShort: boolean): string {
  if (isWeekShort && isPreviousShort) return "each week needs";
  return isWeekShort ? "this week needs" : "the previous week needs";
}

function formatPercent(percent: number): string {
  const rounded = Math.abs(percent).toFixed(1);
  if (rounded === "0.0") return "0.0%";
  return `${percent > 0 ? "+" : "-"}${rounded}%`;
}

/** Like "78.8 kg": at most one decimal, without a trailing ".0". */
function formatKg(kg: number): string {
  return `${Math.round(kg * 10) / 10} kg`;
}
