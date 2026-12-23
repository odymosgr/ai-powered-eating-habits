import type { LoggedMeal } from "@/lib/data/meal-log";
import { longDate } from "@/lib/days";
import { PART_OF_DAY_LABELS } from "@/shared/part-of-day";

// "Replacing Lunch, eaten Thursday, December 17 · 13:00 · at work · with
// colleagues": what a replacement keeps unless its words say otherwise.
export function replacingLine(meal: LoggedMeal): string {
  return [
    `Replacing ${meal.name}, eaten ${longDate(meal.day)}`,
    meal.partOfDay ? PART_OF_DAY_LABELS[meal.partOfDay] : meal.time,
    ...[meal.place, meal.company].flatMap((chip) =>
      chip === null ? [] : [midSentence(chip)],
    ),
  ].join(" · ");
}

// "At work" → "at work". A chip starting with a name keeps its capital.
function midSentence(chip: string): string {
  return /^(At|In|On|With|Alone|Elsewhere)\b/.test(chip)
    ? chip[0].toLowerCase() + chip.slice(1)
    : chip;
}
