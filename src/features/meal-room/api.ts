import { useQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

import { getLoggedMeal } from "@/lib/data/meal-log";
import { getUnfinishedMeal } from "@/lib/data/meal-room";
import { mealRoomKeys } from "@/lib/meal-queries";

// Read again whenever the screen comes back into focus, as useDayMeals is.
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
