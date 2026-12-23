import { useMutation, useQueryClient } from "@tanstack/react-query";

import { saveBodyweightEntryAttempt } from "@/lib/data/bodyweight";
import { phoneTimezone } from "@/lib/days";
import { newId } from "@/lib/ids";
import { bodyweightKeys } from "@/lib/queries";

type NewAttempt = { day: string; weightKg: number | null; confirmed: boolean };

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
        timezone: phoneTimezone(),
      },
      options,
    );
  }

  return { save, isPending: mutation.isPending, isError: mutation.isError };
}
