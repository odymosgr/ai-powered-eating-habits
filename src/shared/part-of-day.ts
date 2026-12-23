// Imports carry their .ts extension, which Deno requires.
import type { PARTS_OF_DAY } from "./parse-output.ts";

export type PartOfDay = (typeof PARTS_OF_DAY)[number];

export const PART_OF_DAY_LABELS: Record<PartOfDay, string> = {
  morning: "Morning",
  lunchtime: "Lunchtime",
  afternoon: "Afternoon",
  evening: "Evening",
  lateNight: "Late night",
};

// Fixed bands, tuned with the evals (spec #10, When eaten). Done's RPC uses
// each band's middle when only a part of the day is known.
const BANDS: { from: number; part: PartOfDay }[] = [
  { from: 22, part: "lateNight" },
  { from: 18, part: "evening" },
  { from: 15, part: "afternoon" },
  { from: 11, part: "lunchtime" },
  { from: 5, part: "morning" },
];

// The part of the day a meal was eaten in, on the clock where it was eaten.
export function partOfDay(eatenAt: Date, timezone: string): PartOfDay {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(eatenAt),
  );
  return BANDS.find((band) => hour >= band.from)?.part ?? "lateNight";
}
