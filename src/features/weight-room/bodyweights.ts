import type { Bodyweight } from "@/lib/data/bodyweight";
import { addDays, startOfDay } from "@/lib/days";

/** The day's bodyweight, or null when it has none. */
export function bodyweightOn(
  bodyweights: Bodyweight[],
  day: string,
): number | null {
  return bodyweights.find((b) => b.day === day)?.weightKg ?? null;
}

/**
 * Why saving `weightKg` (null clears) on `day` needs a confirmation pop-up,
 * one line per reason; empty when it needs none. Rules: spec #1.
 */
export function confirmationReasons(
  bodyweights: Bodyweight[],
  day: string,
  weightKg: number | null,
): string[] {
  const bodyweight = bodyweightOn(bodyweights, day);
  if (weightKg === bodyweight) return [];

  if (weightKg === null) return [`Clear ${bodyweight} kg?`];

  const reasons: string[] = [];
  if (bodyweight !== null) {
    reasons.push(`Replace ${bodyweight} kg with ${weightKg} kg?`);
  }
  const recent = latestBodyweightBefore(bodyweights, day);
  if (recent !== null && Math.abs(weightKg - recent) / recent > 0.05) {
    reasons.push(
      `Are you sure? ${weightKg} kg is more than 5% from ${recent} kg.`,
    );
  }
  return reasons;
}

/** The bodyweight of the latest day, among the 7 before `day`, that has one. */
function latestBodyweightBefore(
  bodyweights: Bodyweight[],
  day: string,
): number | null {
  for (let count = 1; count <= 7; count++) {
    const bodyweight = bodyweightOn(bodyweights, addDays(day, -count));
    if (bodyweight !== null) return bodyweight;
  }
  return null;
}

/** Monday to Sunday of the week holding `day`. */
export function weekOf(day: string): string[] {
  // getDay() counts from Sunday = 0.
  const monday = addDays(day, -((startOfDay(day).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, count) => addDays(monday, count));
}

/** Today and the 6 days before it: the days a user can set or clear (spec #1). */
export function isEditable(day: string, today: string): boolean {
  return day <= today && day >= addDays(today, -6);
}

/**
 * The chart's weight window: 5 kg with whole-kg ends, centred on the average
 * of `weights`, moved or widened just enough to hold them all (spec #1).
 * Null when there are none.
 */
export function weightWindow(
  weights: number[],
): { bottom: number; top: number } | null {
  if (weights.length === 0) return null;
  const lowest = Math.floor(Math.min(...weights));
  const highest = Math.ceil(Math.max(...weights));
  const size = Math.max(5, highest - lowest);
  const centred = Math.round(average(weights) - 2.5);
  const bottom = Math.min(Math.max(centred, highest - size), lowest);
  return { bottom, top: bottom + size };
}

/** A group's average bodyweight against the group before it, and the change in %. */
export type Trend = { average: number; before: number; percent: number };

/**
 * The last 3 days ending today against the 3 days before them. Null when
 * either group has fewer than 2 bodyweights (spec #1).
 */
export function recentTrend(
  bodyweights: Bodyweight[],
  today: string,
): Trend | null {
  const weightsFrom = (from: number) =>
    weightsOn(
      bodyweights,
      [from, from + 1, from + 2].map((count) => addDays(today, -count)),
    );
  return trendBetween(weightsFrom(0), weightsFrom(3), 2);
}

/**
 * The week starting `monday` against the previous week. Null when either week
 * has fewer than 4 days with a bodyweight (spec #1).
 */
export function weekTrend(
  bodyweights: Bodyweight[],
  monday: string,
): Trend | null {
  return trendBetween(
    weightsOn(bodyweights, weekOf(monday)),
    weightsOn(bodyweights, weekOf(addDays(monday, -7))),
    4,
  );
}

function trendBetween(
  group: number[],
  before: number[],
  minimum: number,
): Trend | null {
  if (group.length < minimum || before.length < minimum) return null;
  const [groupAverage, beforeAverage] = [average(group), average(before)];
  return {
    average: groupAverage,
    before: beforeAverage,
    percent: ((groupAverage - beforeAverage) / beforeAverage) * 100,
  };
}

/** Like "Nov Week 5": the month of the week's Monday, and the week numbered 1–5 within it. */
export function weekLabel(monday: string): string {
  const date = startOfDay(monday);
  const month = date.toLocaleDateString("en-US", { month: "short" });
  return `${month} Week ${Math.ceil(date.getDate() / 7)}`;
}

export type WeekCard = {
  monday: string;
  /** Like "Nov '26 week 4": the month of its Monday, numbered 1–5 within it. */
  label: string;
  daysWithBodyweight: number;
};

/**
 * The week picker's cards, oldest first: from the week of the first
 * bodyweight to the current week, or the current week alone (spec #1).
 * `bodyweights` come oldest first.
 */
export function weekCards(
  bodyweights: Bodyweight[],
  today: string,
): WeekCard[] {
  const firstDay = bodyweights[0]?.day ?? today;
  const cards: WeekCard[] = [];
  const currentMonday = weekOf(today)[0];
  for (
    let monday = weekOf(firstDay)[0];
    monday <= currentMonday;
    monday = addDays(monday, 7)
  ) {
    const date = startOfDay(monday);
    const month = date.toLocaleDateString("en-US", { month: "short" });
    const year = String(date.getFullYear()).slice(-2);
    cards.push({
      monday,
      label: `${month} '${year} week ${Math.ceil(date.getDate() / 7)}`,
      daysWithBodyweight: weightsOn(bodyweights, weekOf(monday)).length,
    });
  }
  return cards;
}

/** The weights of `days`, skipping days without a bodyweight. */
export function weightsOn(bodyweights: Bodyweight[], days: string[]): number[] {
  return days.flatMap((day) => {
    const bodyweight = bodyweightOn(bodyweights, day);
    return bodyweight === null ? [] : [bodyweight];
  });
}

function average(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}
