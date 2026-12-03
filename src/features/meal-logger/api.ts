import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { getOpenThread, sendLogMessage } from "@/lib/data/meal-log";
import { phoneTimezone } from "@/lib/days";
import { newId } from "@/lib/ids";

// Every key starts with "mealLog", so a save can refresh them all by that prefix.
const mealLogKeys = {
  all: ["mealLog"] as const,
  openThread: ["mealLog", "openThread"] as const,
};

export function useOpenThread() {
  return useQuery({ queryKey: mealLogKeys.openThread, queryFn: getOpenThread });
}

// threadId is the open thread's, or undefined to start a new one.
export function useSendLogMessage(threadId: string | undefined) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: sendLogMessage,
    // Returning the refetch keeps the send pending until the bubble shows.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: mealLogKeys.all }),
  });

  function send(text: string, options?: { onSuccess?: () => void }) {
    mutation.mutate(
      {
        threadId: threadId ?? newId(),
        messageId: newId(),
        text,
        timezone: phoneTimezone(),
      },
      options,
    );
  }

  // Resends the failed words with their IDs: the first try may have landed,
  // with only its reply lost.
  function retry(options?: { onSuccess?: () => void }) {
    if (mutation.variables) mutation.mutate(mutation.variables, options);
  }

  return {
    send,
    retry,
    isPending: mutation.isPending,
    isError: mutation.isError,
  };
}
