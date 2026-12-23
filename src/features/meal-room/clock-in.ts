import { localDay, localTime } from "@/shared/local-day";

// The calendar day and the minute after midnight on a timezone's clock.
export function clockIn(
  instant: string,
  timezone: string,
): { day: string; minute: number } {
  const [hours, minutes] = localTime(instant, timezone).split(":").map(Number);
  return { day: localDay(instant, timezone), minute: hours * 60 + minutes };
}
