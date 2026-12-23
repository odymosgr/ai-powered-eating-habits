import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";

import { getLoggedMeal } from "@/lib/data/meal-log";
import {
  getUnfinishedMeal,
  type MealRemoval,
  removeMeal,
} from "@/lib/data/meal-room";
import { newId } from "@/lib/ids";
import { mealRoomKeys } from "@/lib/meal-queries";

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

type RemoveCallbacks = {
  onSuccess: () => void;
  // `retry` saves the same removal again, so one that did land isn't doubled.
  onError: (retry: () => void) => void;
};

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

  function save(removal: MealRemoval, { onSuccess, onError }: RemoveCallbacks) {
    mutate(removal, {
      onSuccess,
      onError: () => onError(() => save(removal, { onSuccess, onError })),
    });
  }

  function remove(mealEventId: string, callbacks: RemoveCallbacks) {
    save({ id: newId(), mealEventId }, callbacks);
  }

  return { remove, isPending, isSuccess };
}
