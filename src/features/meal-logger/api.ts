import {
  type QueryClient,
  skipToken,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";

import {
  abandonLogThread,
  type ChoiceKind,
  type NewThreadChoice,
  type ThreadToFinish,
  finishLogThread,
  getLoggedMeal,
  getOpenThread,
  type LoggedMeal,
  type NewLogMessage,
  type OpenThread,
  parseLogThread,
  saveThreadChoices,
  sendLogMessage,
} from "@/lib/data/meal-log";
import { isRefused } from "@/lib/data/refusal";
import { isInWeekToLog, phoneTimezone, todayNow } from "@/lib/days";
import { newId } from "@/lib/ids";

// Every key starts with "mealLog", so a save can refresh them all by that prefix.
const mealLogKeys = {
  all: ["mealLog"] as const,
  openThread: ["mealLog", "openThread"] as const,
  replacedMeal: (id: string | null) => ["mealLog", "replacedMeal", id] as const,
  loggedMeal: (id: string) => ["mealLog", "loggedMeal", id] as const,
};

// The parse calls, kept in the app's one cache, so a screen opened again sees
// a call an earlier one left in flight.
const parseMutationKey = ["mealLog", "parse"] as const;

const refreshMealLog = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({ queryKey: mealLogKeys.all });

// A meal is written once, by Done, and never changes.
const loggedMealQuery = (id: string) => ({
  queryKey: mealLogKeys.loggedMeal(id),
  queryFn: () => getLoggedMeal(id),
  staleTime: Infinity,
});

const replacedMealQuery = (id: string) => ({
  queryKey: mealLogKeys.replacedMeal(id),
  queryFn: () => getLoggedMeal(id),
});

export function useOpenThread() {
  return useQuery({ queryKey: mealLogKeys.openThread, queryFn: getOpenThread });
}

// Has the AI read the open thread. A call that errors or times out is retried
// once at once, which is safe since parses never overwrite each other; then
// the refetched thread says whether to show Retry (spec #10, Flow).
export function useParseLogThread() {
  const queryClient = useQueryClient();
  const { data: thread, isFetchedAfterMount } = useOpenThread();
  const mutation = useMutation({
    mutationKey: parseMutationKey,
    // Not parseLogThread itself: TanStack passes a second argument.
    mutationFn: (threadId: string) => parseLogThread(threadId),
    retry: 1,
    retryDelay: 0,
    onSettled: () => refreshMealLog(queryClient),
  });
  const callsInFlight = useIsMutating({
    mutationKey: parseMutationKey,
    predicate: (call) => call.state.variables === thread?.id,
  });

  const isUnread = !!thread && hasUnreadWords(thread);
  // An unread thread with no call in flight, that this screen hasn't asked
  // about, was left mid-parse (the app closed, or the call died): it's read
  // again on opening. Once asked, only Retry asks again, or a failing call
  // would keep the dots up forever. A cached status waits for the refetch.
  const stalledId =
    isUnread &&
    isFetchedAfterMount &&
    callsInFlight === 0 &&
    mutation.variables !== thread.id
      ? thread.id
      : undefined;
  const { mutate } = mutation;
  // Fires a call; nothing to clean up, since a parse left running is harmless.
  useEffect(() => {
    if (stalledId) mutate(stalledId);
  }, [stalledId, mutate]);

  // A call for a thread left by Start over no longer holds up this one.
  const isParsing =
    (mutation.isPending && mutation.variables === thread?.id) ||
    callsInFlight > 0 ||
    stalledId !== undefined ||
    (isUnread && !isFetchedAfterMount);
  return {
    parse: mutate,
    retry: () => thread && mutate(thread.id),
    isParsing,
    canRetry: !isParsing && (isUnread || thread?.parseStatus === "failed"),
  };
}

// Words no parse has read yet: a thread marked pending (saving words marks it,
// spec #10, Flow), or added words in a cached thread that still reads "parsed".
function hasUnreadWords(thread: OpenThread) {
  if (thread.parseStatus === "pending") return true;
  const active = thread.parses.find((parse) => parse.isActive);
  return (
    thread.parseStatus === "parsed" &&
    active?.messageId !== thread.messages.at(-1)?.id
  );
}

// The database refuses to start a replacement once the old meal is gone or its
// day left the week to log, and would refuse every retry. Gone, there's nothing
// left to replace, so the same words start a log for its day. The meal read
// again here also updates what the screen says the log is for.
async function sendWords(queryClient: QueryClient, message: NewLogMessage) {
  try {
    await sendLogMessage(message);
  } catch (error) {
    if (message.replacedMealId === null || !isRefused(error)) throw error;
    const { isRemoved, day, timezone } = await queryClient.fetchQuery(
      replacedMealQuery(message.replacedMealId),
    );
    if (!isRemoved || !isInWeekToLog(day, todayNow(timezone))) throw error;
    await sendLogMessage({ ...message, replacedMealId: null });
  }
}

// Saves the words, then has the AI read them: save, then call, then wait
// (spec #10, Flow). threadId is the open thread's, or undefined to start a new
// one, pinned to pinnedDay and replacing a meal if they're given.
export function useSendLogMessage(
  threadId: string | undefined,
  pinnedDay: string | null,
  replaced: LoggedMeal | null,
  parse: (threadId: string) => void,
) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (message: NewLogMessage) => sendWords(queryClient, message),
    // Returning the refetch keeps the send pending until the bubble shows.
    onSuccess: async (_, message) => {
      parse(message.threadId);
      await refreshMealLog(queryClient);
    },
  });

  function send(text: string, options?: { onSuccess?: () => void }) {
    mutation.mutate(
      {
        threadId: threadId ?? newId(),
        messageId: newId(),
        text,
        // A replacement keeps the clock its meal was eaten on.
        timezone: replaced?.timezone ?? phoneTimezone(),
        pinnedDay,
        replacedMealId: replaced?.id ?? null,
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
    // The old meal is still there, so its day left the week: no retry can work.
    isReplacementRefused:
      isRefused(mutation.error) && mutation.variables?.replacedMealId !== null,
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

// The questions step: one tap answers or skips, saved at once against the
// parse the user saw (spec #10, Schema). A retried tap is a new choice: the
// latest one wins, so one whose first try landed changes nothing.
export function useAnswerQuestion(threadId: string, parseId: string) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: saveThreadChoices,
    // Returning the refetch keeps the answers busy until the next step shows.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: mealLogKeys.openThread }),
  });

  // A null value skips the question.
  function reply(questionKey: string, value: string | null) {
    mutation.mutate([
      {
        id: newId(),
        threadId,
        parseId,
        kind: value === null ? "skip" : "answer",
        targetKey: questionKey,
        value,
      },
    ]);
  }

  return { reply, isSaving: mutation.isPending, isError: mutation.isError };
}

// The meal a log replaces, if it does. Unlike useLoggedMeal's, it's read again:
// it can be removed meanwhile.
export function useReplacedMeal(id: string | null) {
  return useQuery(
    id === null
      ? { queryKey: mealLogKeys.replacedMeal(id), queryFn: skipToken }
      : replacedMealQuery(id),
  );
}

// Start over: abandons the open thread, then refetches, so the button stays
// busy until the empty screen shows. The replaced meal too: a new replacement
// can start only while it's there.
export function useStartOver() {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    // Not abandonLogThread itself: TanStack passes a second argument.
    mutationFn: (threadId: string) => abandonLogThread(threadId),
    onSuccess: () => refreshMealLog(queryClient),
  });

  return {
    startOver: (threadId: string) => mutation.mutate(threadId),
    isStartingOver: mutation.isPending,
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
