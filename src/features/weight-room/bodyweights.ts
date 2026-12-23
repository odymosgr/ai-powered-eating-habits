import type { Bodyweight } from "@/lib/data/bodyweight";
import { addDays, oldestDay, startOfDay, weekOf } from "@/lib/days";

export function bodyweightOn(
  bodyweights: Bodyweight[],
  day: string,
): number | null {
  return bodyweights.find((b) => b.day === day)?.weightKg ?? null;
}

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

export function isEditable(day: string, today: string): boolean {
  return day <= today && day >= addDays(today, -6);
}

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

export type Trend =
  | { isNA: false; average: number; before: number; percent: number }
  | { isNA: true; isGroupShort: boolean; isBeforeShort: boolean };

export function recentTrend(bodyweights: Bodyweight[], today: string): Trend {
  const weightsFrom = (from: number) =>
    weightsOn(
      bodyweights,
      [from, from + 1, from + 2].map((count) => addDays(today, -count)),
    );
  return trendBetween(weightsFrom(0), weightsFrom(3), 2);
}

export function weeklyTrend(bodyweights: Bodyweight[], monday: string): Trend {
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
): Trend {
  const isGroupShort = group.length < minimum;
  const isBeforeShort = before.length < minimum;
  if (isGroupShort || isBeforeShort) {
    return { isNA: true, isGroupShort, isBeforeShort };
  }
  const [groupAverage, beforeAverage] = [average(group), average(before)];
  return {
    isNA: false,
    average: groupAverage,
    before: beforeAverage,
    percent: ((groupAverage - beforeAverage) / beforeAverage) * 100,
  };
}

export function weekLabel(monday: string): { month: string; week: string } {
  const date = startOfDay(monday);
  return {
    month: date.toLocaleDateString("en-US", { month: "short" }),
    week: `Week ${Math.ceil(date.getDate() / 7)}`,
  };
}

export type WeekCard = {
  monday: string;
  label: { month: string; week: string };
  daysWithBodyweight: number;
  isLocked: boolean;
};

export function pickerRange(
  signUpDay: string,
  today: string,
): { first: string; current: string } {
  return {
    first: oldestDay(signUpDay),
    current: weekOf(today)[0],
  };
}

export function pickerCards(
  bodyweights: Bodyweight[],
  selected: string,
  first: string,
  current: string,
): WeekCard[] {
  const start = selected === first ? first : addDays(selected, -7);
  return [0, 1, 2].map((count) => {
    const monday = addDays(start, count * 7);
    return {
      monday,
      label: weekLabel(monday),
      daysWithBodyweight: weightsOn(bodyweights, weekOf(monday)).length,
      isLocked: monday > current,
    };
  });
}

export function weightsOn(bodyweights: Bodyweight[], days: string[]): number[] {
  return days.flatMap((day) => {
    const bodyweight = bodyweightOn(bodyweights, day);
    return bodyweight === null ? [] : [bodyweight];
  });
}

function average(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}
