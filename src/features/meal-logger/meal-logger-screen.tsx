import { useLocalSearchParams } from "expo-router";
import { type ComponentRef, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Dialog, type DialogContent } from "@/components/ui/dialog";
import { saveFailedDialog } from "@/components/ui/save-failed-dialog";
import {
  addDays,
  dayFromParam,
  isInWeekToLog,
  longDate,
  useToday,
} from "@/lib/days";

import {
  useFinishLogThread,
  useOpenThread,
  useParseLogThread,
  useSendLogMessage,
  useStartOver,
} from "./api";
import { DoneButton } from "./components/done-button";
import { eatenDay, isLogFull, threadEntries } from "./thread-entries";
import { GuessesBubble } from "./components/guesses-bubble";
import { InputRow } from "./components/input-row";
import { MealResult } from "./components/meal-result";
import { QuestionBubble } from "./components/question-bubble";
import { styles } from "./styles";
import { useKeyboardOverlap } from "./use-keyboard-overlap";
import { WaveDots } from "./components/wave-dots";

export function MealLoggerScreen() {
  const { day: dayParam } = useLocalSearchParams<{ day?: string }>();
  const today = useToday();
  const { data: thread, isError } = useOpenThread();
  // What Done holds the open log's week to log against.
  const threadToday = useToday(thread?.timezone);
  // The day the next new log is pinned to, or null for none: the one the Meal
  // Room opened this for, then the last log's own.
  const [nextDay, setNextDay] = useState(() =>
    dayParam === undefined
      ? null
      : dayFromParam(dayParam, addDays(today, -6), today),
  );
  // Opened to start a pinned log: a thread already open must be continued or
  // abandoned first.
  const [isStartingPinned, setIsStartingPinned] = useState(nextDay !== null);
  const pinnedDay = thread ? thread.pinnedDay : nextDay;
  const parsing = useParseLogThread();
  const sending = useSendLogMessage(thread?.id, pinnedDay, parsing.parse);
  const finishing = useFinishLogThread(thread?.id);
  const startingOver = useStartOver();
  const insets = useSafeAreaInsets();
  const root = useRef<ComponentRef<typeof View>>(null);
  const keyboardOverlap = useKeyboardOverlap(root);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // A meal counts as logged only after Done.
  if (finishing.mealEventId) {
    return (
      <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
        <MealResult
          mealEventId={finishing.mealEventId}
          onLogAnother={finishing.reset}
        />
      </View>
    );
  }

  // Undefined until it loads; null when there's no open thread. Sending
  // before then could start a second thread beside an open one.
  if (thread === undefined) {
    return (
      <View style={[styles.screen, styles.message]}>
        {isError ? (
          <Text style={styles.error}>{"Couldn't load your meal log."}</Text>
        ) : (
          <Text style={styles.muted}>Loading…</Text>
        )}
      </View>
    );
  }

  const isFull = !!thread && isLogFull(thread);
  const isPastDay = pinnedDay !== null && pinnedDay < today;
  const openingLine = isPastDay
    ? `Logging a meal for ${longDate(pinnedDay)}`
    : null;

  // The next log keeps this one's day, unless that day can't take meals anymore.
  function keepPinnedDay() {
    const canLog = pinnedDay !== null && isInWeekToLog(pinnedDay, today);
    setNextDay(canLog ? pinnedDay : null);
  }

  function startPinnedLog() {
    if (!thread) return;
    // Until it works, so a failure asks again.
    setIsStartingPinned(true);
    startingOver.startOver(thread.id);
  }

  const dialog =
    thread && isStartingPinned && !startingOver.isStartingOver
      ? startingOver.isError
        ? saveFailedDialog("pencil", startPinnedLog)
        : unfinishedMealDialog(startPinnedLog)
      : null;

  return (
    <View
      ref={root}
      style={[
        styles.screen,
        {
          paddingBottom: keyboardOverlap > 0 ? keyboardOverlap : insets.bottom,
        },
      ]}
    >
      <View style={styles.topRow}>
        <Text style={styles.small}>
          {isPastDay ? longDate(pinnedDay) : "Today"} · new meal
        </Text>
        {thread ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start over"
            disabled={startingOver.isStartingOver || finishing.isFinishing}
            onPress={() => {
              keepPinnedDay();
              startingOver.startOver(thread.id);
            }}
          >
            <Text style={styles.startOver}>Start over</Text>
          </Pressable>
        ) : null}
      </View>
      {startingOver.isError ? (
        <Text style={[styles.error, styles.sendError]}>
          Couldn&apos;t start over. Tap Start over again.
        </Text>
      ) : null}
      {!thread ? (
        <View style={styles.empty}>
          {openingLine ? <Text style={styles.body}>{openingLine}</Text> : null}
          <Text style={styles.emptyTitle}>What did you eat?</Text>
          <Text style={styles.muted}>
            Tap the mic and say it in one sentence
          </Text>
        </View>
      ) : (
        <ScrollView
          ref={scroll}
          contentContainerStyle={styles.thread}
          onContentSizeChange={() => scroll.current?.scrollToEnd()}
        >
          {openingLine ? (
            <View style={styles.aiBubble}>
              <Text style={styles.body}>{openingLine}</Text>
            </View>
          ) : null}
          <View style={styles.aiBubble}>
            <Text style={styles.body}>What did you eat?</Text>
          </View>
          {threadEntries(thread).map((entry) =>
            entry.kind === "words" ? (
              <View key={entry.id} style={styles.userBubble}>
                <Text style={styles.userText}>{entry.text}</Text>
              </View>
            ) : entry.kind === "guesses" ? (
              <GuessesBubble
                // Keyed by parse: a new parse starts its step afresh.
                key={`guesses-${entry.parseId}`}
                threadId={thread.id}
                parseId={entry.parseId}
                chips={entry.chips}
                isLatest={entry.isLatest && !parsing.isParsing}
              />
            ) : entry.kind === "question" ? (
              <QuestionBubble
                key={`question-${entry.parseId}-${entry.question.key}`}
                threadId={thread.id}
                parseId={entry.parseId}
                question={entry.question}
                reply={entry.reply}
                isLatest={entry.isLatest && !parsing.isParsing}
                startDay={thread.startDay}
                today={threadToday}
              />
            ) : (
              <View key={`confirm-${entry.parseId}`} style={styles.aiBubble}>
                <Text style={styles.body}>
                  Everything important recorded for the meal?
                </Text>
                {entry.isLatest && !parsing.isParsing ? (
                  <>
                    {finishing.isFinishing ? null : (
                      <Text style={styles.small}>
                        {isFull
                          ? "This log is full. Tap Done, then log the rest as a new meal."
                          : "Type or speak below to add more."}
                      </Text>
                    )}
                    <DoneButton
                      isFinishing={finishing.isFinishing}
                      onPress={() => {
                        keepPinnedDay();
                        finishing.finish();
                      }}
                    />
                    {finishing.isError ? (
                      <Text style={styles.error}>
                        {isInWeekToLog(eatenDay(thread), threadToday)
                          ? "Couldn't finish the log. Tap Done to try again."
                          : thread.pinnedDay
                            ? "This day is more than a week ago, so its meals can't change. Tap Start over."
                            : "This meal was eaten more than a week ago, so it can't be logged anymore. Tap Start over."}
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </View>
            ),
          )}
          {parsing.isParsing ? (
            <View
              accessible
              accessibilityLabel="Reading your words"
              style={styles.aiBubble}
            >
              <WaveDots />
            </View>
          ) : parsing.canRetry ? (
            <View style={styles.aiBubble}>
              <Text style={styles.error}>Couldn&apos;t read that.</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry reading"
                onPress={parsing.retry}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>↻ Retry</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      )}
      {sending.isError ? (
        <Text style={[styles.error, styles.sendError]}>
          Couldn&apos;t save that. Tap Retry.
        </Text>
      ) : null}
      {isFull ? null : (
        <InputRow
          onSend={(...message) => {
            // The thread open from here on is this screen's own.
            setIsStartingPinned(false);
            sending.send(...message);
          }}
          onRetry={sending.retry}
          isPending={
            sending.isPending ||
            parsing.isParsing ||
            finishing.isFinishing ||
            startingOver.isStartingOver
          }
          isFailed={sending.isError}
        />
      )}
      {/* Closing it any other way than Start over continues the meal. */}
      <Dialog content={dialog} onClose={() => setIsStartingPinned(false)} />
    </View>
  );
}

function unfinishedMealDialog(startOver: () => void): DialogContent {
  return {
    icon: "pencil",
    title: "You have an unfinished meal",
    message: "Continue it, or start over?",
    actions: [
      { label: "Continue", kind: "confirm" },
      { label: "Start over", kind: "danger", onPress: startOver },
    ],
  };
}
