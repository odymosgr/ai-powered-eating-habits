import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import type { Bodyweight } from "@/lib/data/bodyweight";

import { recentTrend, weekTrend } from "./bodyweights";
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
      {isHelpOpen ? (
        <Text style={styles.muted}>
          {trend.explanation ?? "N/A due to missing data"}
        </Text>
      ) : null}
    </View>
  );
}

/** The trend the header shows; `percent` and `explanation` are null without one. */
type TrendText = {
  name: string;
  percent: string | null;
  explanation: string | null;
};

// The current week shows the recent trend; a past week its week trend (spec #1).
function trendText(
  bodyweights: Bodyweight[],
  week: string[],
  today: string,
): TrendText {
  const isCurrentWeek = week.includes(today);
  const name = isCurrentWeek ? "Recent trend" : "Week trend";
  const trend = isCurrentWeek
    ? recentTrend(bodyweights, today)
    : weekTrend(bodyweights, week[0]);
  if (!trend) return { name, percent: null, explanation: null };
  const percent = formatPercent(trend.percent);
  const [average, before] = [formatKg(trend.average), formatKg(trend.before)];
  return {
    name,
    percent,
    explanation: isCurrentWeek
      ? `The last 3 days average ${average} kg, against ${before} kg in the 3 days before them: ${percent}.`
      : `This week averages ${average} kg, against ${before} kg the week before: ${percent}.`,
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
