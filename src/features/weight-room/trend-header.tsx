import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import type { Bodyweight } from "@/lib/data/bodyweight";
import { startOfDay } from "@/lib/days";

import { recentTrend, weekLabel, weeklyTrend } from "./bodyweights";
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

  return (
    <View style={styles.header}>
      <Text style={styles.weekTitle}>
        {`${startOfDay(week[0]).getFullYear()} ${weekLabel(week[0])}`}
      </Text>
      <View style={styles.subtitles}>
        <Text style={styles.muted}>
          {`${shortDate(week[0])} – ${shortDate(week[6])}`}
        </Text>
        <View style={styles.trendRow}>
          <Text style={styles.trend}>
            {`${trend.name}: ${trend.percent ?? "N/A"}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`About the ${trend.name.toLowerCase()}`}
            onPress={() => setHelpOpen((open) => !open)}
            style={({ pressed }) => [styles.help, pressed && styles.dimmed]}
          >
            <Text style={styles.helpText}>?</Text>
          </Pressable>
        </View>
      </View>
      {isHelpOpen ? (
        <View style={styles.helpBox}>
          <Text style={styles.helpLine}>{trend.meaning}</Text>
          <Text style={styles.helpLine}>{trend.details}</Text>
        </View>
      ) : null}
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
  /** What the trend is. */
  meaning: string;
  /** Its two averages, or why it's N/A. */
  details: string;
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
  const percent = trend ? formatPercent(trend.percent) : null;
  return {
    name: isCurrentWeek ? "Recent trend" : "Weekly trend",
    percent,
    meaning: isCurrentWeek
      ? "The change from the average of the 3 days before them to the average of the last 3 days."
      : "The change from the week before's average bodyweight to this week's.",
    details: trend
      ? `${formatKg(trend.before)} kg → ${formatKg(trend.average)} kg: ${percent}`
      : isCurrentWeek
        ? "N/A due to missing data: each 3 days need at least 2 bodyweights."
        : "N/A due to missing data: each week needs at least 4 days with a bodyweight.",
  };
}

function formatPercent(percent: number): string {
  const rounded = Math.abs(percent).toFixed(1);
  if (rounded === "0.0") return "0.0%";
  return `${percent > 0 ? "+" : "-"}${rounded}%`;
}

/** At most one decimal, without a trailing ".0". */
function formatKg(kg: number): string {
  return String(Math.round(kg * 10) / 10);
}
