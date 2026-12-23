import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

import {
  type DayMark,
  listCompletedDays,
  listMeals,
  markDay,
} from "./data/meal-room";
import { phoneTimezone } from "./days";
import { newId } from "./ids";

// The days' meals and marks, which the home screen and the Meal Room share.

// Every key starts with "mealRoom", so a change can refresh them all by that prefix.
export const mealRoomKeys = {
  all: ["mealRoom"] as const,
  meals: (from: string, to: string) => ["mealRoom", "meals", from, to] as const,
  completedDays: ["mealRoom", "completedDays"] as const,
  unfinishedMeal: ["mealRoom", "unfinishedMeal"] as const,
  meal: (id: string) => ["mealRoom", "meal", id] as const,
};

// The Meal Logger changes both of these while the screen showing them waits
// under it, so they're read again whenever the screen comes back into focus.
export function useMeals(from: string, to: string) {
  return useQuery({
    queryKey: mealRoomKeys.meals(from, to),
    queryFn: () => listMeals(from, to),
    subscribed: useIsFocused(),
  });
}

export function useDayMeals(day: string) {
  return useMeals(day, day);
}

export function useCompletedDays(from: string, to: string) {
  return useQuery({
    queryKey: [...mealRoomKeys.completedDays, from, to],
    queryFn: () => listCompletedDays(from, to),
    subscribed: useIsFocused(),
  });
}

const markDayKey = ["markDay"];

type MarkCallbacks = {
  onSuccess?: () => void;
  // `retry` saves the same mark again, so one that did land isn't doubled.
  onError: (retry: () => void) => void;
};

export function useMarkDay() {
  const queryClient = useQueryClient();
  const refreshCompletedDays = () =>
    queryClient.invalidateQueries({ queryKey: mealRoomKeys.completedDays });
  const { mutate } = useMutation({
    mutationKey: markDayKey,
    mutationFn: markDay,
    // Returning the refetch keeps the mark pending until the day shows it.
    onSuccess: refreshCompletedDays,
    // The mark may have landed, with only its reply lost. Not returned: offline,
    // the refetch retries for seconds, and the failure must show at once.
    onError: () => {
      void refreshCompletedDays();
    },
  });
  // Any day's mark: one at a time, so two marks never fight over the dialog.
  const isPending = useIsMutating({ mutationKey: markDayKey }) > 0;

  function save(mark: DayMark, { onSuccess, onError }: MarkCallbacks) {
    mutate(mark, {
      onSuccess,
      onError: () => onError(() => save(mark, { onSuccess, onError })),
    });
  }

  function mark(day: string, completed: boolean, callbacks: MarkCallbacks) {
    save({ id: newId(), day, completed, timezone: phoneTimezone() }, callbacks);
  }

  return { mark, isPending };
}
