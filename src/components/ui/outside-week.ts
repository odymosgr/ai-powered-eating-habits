import { longDate } from "@/lib/days";

import type { DialogContent } from "./dialog";

// Why a day outside the week to log can't take a meal, or a meal on it can't be
// replaced (plan §3.3).
export function outsideWeekLine(day: string, replacedName?: string): string {
  return replacedName === undefined
    ? `A meal can't be logged for ${longDate(day)}: only today and the 6 days before can change.`
    : `${replacedName}, eaten ${longDate(day)}, can't be changed: only today and the 6 days before can.`;
}

export function outsideWeekDialog(
  day: string,
  replacedName?: string,
): DialogContent {
  return {
    icon: "calendar",
    title: "More than a week ago",
    message: outsideWeekLine(day, replacedName),
    actions: [{ label: "OK", kind: "confirm" }],
  };
}
