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
    // A failed send may have landed with only its reply lost, so its thread is
    // kept even when the words change; its message ID only when they don't.
    const failed = mutation.isError ? mutation.variables : undefined;
    mutation.mutate(
      {
        threadId: threadId ?? failed?.threadId ?? newId(),
        messageId: failed?.text === text ? failed.messageId : newId(),
        text,
        timezone: phoneTimezone(),
      },
      options,
    );
  }

  return { send, isPending: mutation.isPending, isError: mutation.isError };
}
