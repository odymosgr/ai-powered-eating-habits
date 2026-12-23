import { addDays, startOfDay, weekdayName } from "@/lib/days";

// "Today", "Yesterday", or the weekday.
export function dayTitle(day: string, today: string): string {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  return weekdayName(day);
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
