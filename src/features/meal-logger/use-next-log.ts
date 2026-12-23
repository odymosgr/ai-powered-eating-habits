import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { isInWeekToLog, parseDay, useToday } from "@/lib/days";

import { useReplacedMeal } from "./api";

// What the next new log is for: the day the Meal Room opened the screen for and
// the meal it replaces, then what the last log leaves it (`set`).
export function useNextLog() {
  const params = useLocalSearchParams<{ day?: string; replace?: string }>();
  const [{ day, replacedId }, setNext] = useState(() => ({
    // Null leaves the day to the words.
    day: parseDay(params.day),
    replacedId: params.replace ?? null,
  }));
  const { data: meal, isError } = useReplacedMeal(replacedId);
  // A meal removed meanwhile can't be replaced: the log is then only for its day.
  const replaced = meal && !meal.isRemoved ? meal : null;
  const pinnedDay = replaced?.day ?? day;
  // A replacement keeps the clock its meal was eaten on.
  const today = useToday(replaced?.timezone);

  return {
    pinnedDay,
    replaced,
    today,
    canStart: pinnedDay === null || isInWeekToLog(pinnedDay, today),
    isLoading: replacedId !== null && !meal,
    isError,
    set: (nextDay: string | null, nextReplacedId: string | null) =>
      setNext({ day: nextDay, replacedId: nextReplacedId }),
  };
}
