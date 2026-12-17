import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  type ChoiceKind,
  type NewThreadChoice,
  type ThreadToFinish,
  finishLogThread,
  getLoggedMeal,
  getOpenThread,
  parseLogThread,
  saveThreadChoices,
  sendLogMessage,
} from "@/lib/data/meal-log";
import { phoneTimezone } from "@/lib/days";
import { newId } from "@/lib/ids";

// Every key starts with "mealLog", so a save can refresh them all by that prefix.
const mealLogKeys = {
  all: ["mealLog"] as const,
  openThread: ["mealLog", "openThread"] as const,
  loggedMeal: (id: string) => ["mealLog", "loggedMeal", id] as const,
};

// A meal is written once, by Done, and never changes.
const loggedMealQuery = (id: string) => ({
  queryKey: mealLogKeys.loggedMeal(id),
  queryFn: () => getLoggedMeal(id),
  staleTime: Infinity,
});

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

// The guesses step: drop and restore taps, then Lock info keeps the guesses
// left. Each tap and each kept guess is its own choice, against the parse the
// user saw (spec #10, Schema).
export function useLockInfo(threadId: string, parseId: string) {
  const queryClient = useQueryClient();
  // Unsaved input, like the field's text: Lock info saves the taps with it.
  const [taps, setTaps] = useState<NewThreadChoice[]>([]);
  const mutation = useMutation({
    mutationFn: saveThreadChoices,
    // Returning the refetch keeps Lock info busy until the next step shows.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: mealLogKeys.openThread }),
  });

  const choice = (kind: ChoiceKind, targetKey: string): NewThreadChoice => ({
    // Made at the tap, so the IDs order the taps: the latest choice wins.
    id: newId(),
    threadId,
    parseId,
    kind,
    targetKey,
    value: null,
  });

  function isDroppedNow(key: string) {
    return taps.findLast((tap) => tap.targetKey === key)?.kind === "drop";
  }

  function toggle(key: string) {
    setTaps([...taps, choice(isDroppedNow(key) ? "restore" : "drop", key)]);
  }

  // A retry resends the taps with their IDs, so one whose first try landed
  // saves nothing twice; a second copy of a lock changes nothing.
  function lock(kept: string[]) {
    mutation.mutate([...taps, ...kept.map((key) => choice("lock", key))]);
  }

  return {
    toggle,
    isDroppedNow,
    lock,
    isLocking: mutation.isPending,
    isError: mutation.isError,
  };
}

export function useLoggedMeal(id: string) {
  return useQuery(loggedMealQuery(id));
}

// Done: finishes the open thread into a meal event, then fetches the meal, so
// Done stays busy until the meal can show (spec #10, UI).
export function useFinishLogThread(threadId: string | undefined) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (done: ThreadToFinish) => {
      await finishLogThread(done);
      await queryClient.fetchQuery(loggedMealQuery(done.mealEventId));
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: mealLogKeys.openThread }),
  });

  function finish() {
    if (!threadId) return;
    // A retry reuses the meal event's ID: the first try may have landed, with
    // only its reply lost.
    const retry =
      mutation.isError && mutation.variables?.threadId === threadId
        ? mutation.variables
        : undefined;
    mutation.mutate(retry ?? { threadId, mealEventId: newId() });
  }

  return {
    finish,
    // Back to a new meal.
    reset: mutation.reset,
    isFinishing: mutation.isPending,
    isError: mutation.isError,
    mealEventId: mutation.isSuccess
      ? mutation.variables.mealEventId
      : undefined,
  };
}
