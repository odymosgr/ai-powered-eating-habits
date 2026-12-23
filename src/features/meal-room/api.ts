import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

import { getLoggedMeal } from "@/lib/data/meal-log";
import { getUnfinishedMeal, listMeals } from "@/lib/data/meal-room";

// Every key starts with "mealRoom", so a change can refresh them all by that prefix.
const mealRoomKeys = {
  meals: (day: string) => ["mealRoom", "meals", day] as const,
  unfinishedMeal: ["mealRoom", "unfinishedMeal"] as const,
  meal: (id: string) => ["mealRoom", "meal", id] as const,
};

// The Meal Logger changes both of these while the Meal Room waits under it, so
// they're read again whenever the screen comes back into focus.
export function useDayMeals(day: string) {
  return useQuery({
    queryKey: mealRoomKeys.meals(day),
    queryFn: () => listMeals(day, day),
    subscribed: useIsFocused(),
  });
}

export function useUnfinishedMeal() {
  return useQuery({
    queryKey: mealRoomKeys.unfinishedMeal,
    queryFn: getUnfinishedMeal,
    subscribed: useIsFocused(),
  });
}

export function useMeal(id: string) {
  return useQuery({
    queryKey: mealRoomKeys.meal(id),
    queryFn: () => getLoggedMeal(id),
    // A meal is written once, by Done, and never changes.
    staleTime: Infinity,
  });
}
