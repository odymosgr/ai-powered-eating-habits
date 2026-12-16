import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  getOpenThread,
  parseLogThread,
  sendLogMessage,
} from "@/lib/data/meal-log";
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

// Saves the words, then has the AI read them: save, then call, then wait
// (spec #10, Flow). threadId is the open thread's, or undefined to start a new one.
export function useSendLogMessage(threadId: string | undefined) {
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: mealLogKeys.all });
  const parsing = useMutation({
    mutationFn: parseLogThread,
    onSettled: refresh,
  });
  const mutation = useMutation({
    mutationFn: sendLogMessage,
    // Returning the refetch keeps the send pending until the bubble shows.
    onSuccess: async (_, message) => {
      parsing.mutate(message.threadId);
      await refresh();
    },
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
    isParsing: parsing.isPending,
  };
}
