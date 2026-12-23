import { Pressable, Text, View } from "react-native";

import { answeredDay, answerLabel } from "@/components/ui/meal-answers";
import { dayTitle, isInWeekToLog } from "@/lib/days";

import { useAnswerQuestion } from "../api";
import { styles } from "../styles";
import type { Question, Reply } from "../thread-entries";

// One question, its answers as pills and a Skip link (spec #10, UI), then my
// answer, or "Skipped", as my bubble. Interactive only while it's the latest.
export function QuestionBubble({
  threadId,
  parseId,
  question,
  reply,
  isLatest,
  startDay,
  today,
}: {
  threadId: string;
  parseId: string;
  question: Question;
  reply: Reply | null;
  isLatest: boolean;
  // The day the log was started, and today, both in the log's timezone.
  startDay: string;
  today: string;
}) {
  const answering = useAnswerQuestion(threadId, parseId);
  const isAboutDay = question.sets === "day";
  // Named from today, so a log left open past midnight says "Yesterday" for the
  // day it was started, and offers no day that has left the week to log.
  const labelOf = (value: string) =>
    answerLabel(question, value, startDay, (day) => dayTitle(day, today));
  const answers = isAboutDay
    ? question.answers.filter((value) =>
        isInWeekToLog(answeredDay(value, startDay), today),
      )
    : question.answers;

  return (
    <>
      <View style={styles.aiBubble}>
        <Text style={styles.body}>{question.text}</Text>
        {isLatest && !reply ? (
          <>
            <View style={styles.chips}>
              {answers.map((value) => {
                const label = labelOf(value);
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{
                      busy: answering.isSaving,
                      disabled: answering.isSaving,
                    }}
                    disabled={answering.isSaving}
                    onPress={() => answering.reply(question.key, value)}
                    style={[styles.answer, answering.isSaving && styles.dimmed]}
                  >
                    <Text style={styles.answerText}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {answers.length === 0 ? (
              <Text style={styles.error}>
                This log was started more than a week ago, so it can&apos;t be
                finished. Tap Start over.
              </Text>
            ) : null}
            {/* Without a day, Done would refuse the meal. */}
            {isAboutDay ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Skip"
                accessibilityState={{ disabled: answering.isSaving }}
                disabled={answering.isSaving}
                onPress={() => answering.reply(question.key, null)}
                style={styles.skip}
              >
                <Text style={styles.skipText}>Skip →</Text>
              </Pressable>
            )}
            {answering.isError ? (
              <Text style={styles.error}>
                Couldn&apos;t save that. Tap an answer to try again.
              </Text>
            ) : null}
          </>
        ) : null}
      </View>
      {reply ? (
        reply.value === null ? (
          <View style={[styles.userBubble, styles.skippedBubble]}>
            <Text style={[styles.userText, styles.skippedText]}>Skipped</Text>
          </View>
        ) : (
          <View style={styles.userBubble}>
            <Text style={styles.userText}>{labelOf(reply.value)}</Text>
          </View>
        )
      ) : null}
    </>
  );
}
