import { useEffect, useState } from "react";
import { AppState } from "react-native";

// A day is "YYYY-MM-DD" in the phone's time zone. Strings, unlike Dates,
// compare equal by value, so the same day never looks like a change.
export function toDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// `new Date(day)` would read the string as midnight UTC, not local midnight.
export function startOfDay(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date);
}

export function addDays(day: string, count: number): string {
  const date = startOfDay(day);
  return toDay(
    new Date(date.getFullYear(), date.getMonth(), date.getDate() + count),
  );
}

// Monday to Sunday.
export function weekOf(day: string): string[] {
  // getDay() counts from Sunday = 0.
  const monday = addDays(day, -((startOfDay(day).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, count) => addDays(monday, count));
}

// The first day the app shows: the Monday of the week before the sign-up week,
// so users can log the days just before they joined (spec #1).
export function oldestDay(signUpDay: string): string {
  return addDays(weekOf(signUpDay)[0], -7);
}

// The day in a route's param, held between the oldest day and today. Without
// one, or with one that isn't a day, it's today.
export function dayFromParam(
  param: string | string[] | undefined,
  oldest: string,
  today: string,
): string {
  if (typeof param !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(param)) {
    return today;
  }
  // Rolls a day that doesn't exist over: February 30 is March 2.
  const day = toDay(startOfDay(param));
  if (day > today) return today;
  return day < oldest ? oldest : day;
}

// Meals, day marks and bodyweights change only for today and the 6 days before
// (plan §3.3).
export function isInWeekToLog(day: string, today: string): boolean {
  return day <= today && day >= addDays(today, -6);
}

// The phone's IANA timezone, e.g. Europe/Athens.
export function phoneTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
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

export function longDate(day: string): string {
  return startOfDay(day).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export function useToday(): string {
  // In state, because the React Compiler caches what a render computes: a
  // `new Date()` in render would freeze until the app restarts.
  const [today, setToday] = useState(() => toDay(new Date()));

  useEffect(() => {
    const update = () => setToday(toDay(new Date()));
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") update();
    });
    const timer = setInterval(update, 60_000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, []);

  return today;
}
