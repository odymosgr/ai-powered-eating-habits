import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { signUpDay } from "@/lib/auth";
import {
  listBodyweights,
  saveBodyweightEntryAttempt,
} from "@/lib/data/bodyweight";
import { newId } from "@/lib/ids";

// Every key starts with "bodyweights", so a save can refresh all of the
// bodyweight queries at once by that prefix.
const bodyweightKeys = {
  all: ["bodyweights"] as const,
};

/** All of the user's bodyweights, oldest first: a few thousand at most over years (spec #1). */
export function useBodyweights() {
  return useQuery({
    queryKey: bodyweightKeys.all,
    queryFn: listBodyweights,
  });
}

/** The day the user signed up; fixed, so it's read once. */
export function useSignUpDay() {
  return useQuery({
    queryKey: ["signUpDay"],
    queryFn: signUpDay,
    staleTime: Infinity,
  });
}

type NewAttempt = { day: string; weightKg: number | null; confirmed: boolean };

/**
 * `save(attempt)` sends a new attempt, except the same one right after a
 * failed save: that's a retry, so it keeps its ID.
 */
export function useSaveBodyweightEntryAttempt() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: saveBodyweightEntryAttempt,
    // Returning the refetch keeps the save pending until the new weight shows.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: bodyweightKeys.all }),
  });

  function save(attempt: NewAttempt, options?: { onSuccess?: () => void }) {
    const failed = mutation.isError ? mutation.variables : undefined;
    const isRetry =
      failed?.day === attempt.day &&
      failed.weightKg === attempt.weightKg &&
      failed.confirmed === attempt.confirmed;
    mutation.mutate(
      {
        ...attempt,
        id: isRetry ? failed.id : newId(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
      options,
    );
  }

  return { save, isPending: mutation.isPending, isError: mutation.isError };
}
