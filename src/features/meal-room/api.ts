import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

import { getLoggedMeal } from "@/lib/data/meal-log";
import { getUnfinishedMeal, removeMeal } from "@/lib/data/meal-room";
import { newId } from "@/lib/ids";
import { mealRoomKeys } from "@/lib/meal-queries";
import { type SaveCallbacks, saveRow } from "@/lib/save-row";

// Read again whenever the screen comes back into focus, as useDayMeals is.
export function useUnfinishedMeal() {
  return useQuery({
    queryKey: mealRoomKeys.unfinishedMeal,
    queryFn: getUnfinishedMeal,
    subscribed: useIsFocused(),
  });
}

// Read again on focus too: the meal never changes, but it can be removed.
export function useMeal(id: string) {
  return useQuery({
    queryKey: mealRoomKeys.meal(id),
    queryFn: () => getLoggedMeal(id),
    subscribed: useIsFocused(),
  });
}

export function useRemoveMeal() {
  const queryClient = useQueryClient();
  const { mutate, isPending, isSuccess } = useMutation({
    mutationFn: removeMeal,
    // The day, its totals, its mark and the meal itself. After a failure too:
    // the removal may have landed, with only its reply lost. Not returned, so
    // the outcome shows at once.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: mealRoomKeys.all });
    },
  });

  function remove(mealEventId: string, callbacks: SaveCallbacks) {
    saveRow(mutate, { id: newId(), mealEventId }, callbacks);
  }

  return { remove, isPending, isSuccess };
}
