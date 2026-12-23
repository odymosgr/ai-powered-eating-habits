import { PART_OF_DAY_LABELS } from "@/components/ui/meal-answers";
import type { DayMeal } from "@/lib/data/meal-room";
import { startOfDay, addDays } from "@/lib/days";
import type { Nutrition } from "@/shared/meal-nutrition";

// "Today", "Yesterday", or the weekday.
export function dayTitle(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return weekdayName(day);
}

export function weekdayName(day: string): string {
  return startOfDay(day).toLocaleDateString("en-US", { weekday: "long" });
}

// "November 27"
export function monthDay(day: string): string {
  return startOfDay(day).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
  });
}

// "Nov 27"
export function shortMonthDay(day: string): string {
  return startOfDay(day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

// "Fri 27"
export function weekdayDate(day: string): string {
  const date = startOfDay(day);
  const weekday = date.toLocaleDateString("en-US", { weekday: "short" });
  return `${weekday} ${date.getDate()}`;
}

// "Fri, Nov 27"
export function dayDate(day: string): string {
  return startOfDay(day).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

// A minute after midnight as "08:30". The day's end reads "00:00".
export function clockTime(minute: number): string {
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return `${twoDigits(Math.floor(minute / 60) % 24)}:${twoDigits(minute % 60)}`;
}

// When a meal was eaten. An approximate time shows as the part of the day it
// came from.
export function timeLabel({ partOfDay, minute }: DayMeal): string {
  return partOfDay ? PART_OF_DAY_LABELS[partOfDay] : clockTime(minute);
}

export function mealCount(count: number): string {
  return `${count} ${count === 1 ? "meal" : "meals"}`;
}

export function kcalLabel({ kcal }: Nutrition): string {
  return `≈ ${Math.round(kcal).toLocaleString("en-US")} kcal`;
}

export function macrosLabel({ proteinG, carbsG, fatG }: Nutrition): string {
  return `P:${Math.round(proteinG)} C:${Math.round(carbsG)} F:${Math.round(fatG)}`;
}
