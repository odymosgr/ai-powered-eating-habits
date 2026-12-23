import { Pressable, Text, View } from "react-native";

import { answerLabel } from "@/components/ui/meal-answers";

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
}: {
  threadId: string;
  parseId: string;
  question: Question;
  reply: Reply | null;
  isLatest: boolean;
}) {
  const answering = useAnswerQuestion(threadId, parseId);

  return (
    <>
      <View style={styles.aiBubble}>
        <Text style={styles.body}>{question.text}</Text>
        {isLatest && !reply ? (
          <>
            <View style={styles.chips}>
              {question.answers.map((value) => {
                const label = answerLabel(question, value);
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
            <Text style={styles.userText}>
              {answerLabel(question, reply.value)}
            </Text>
          </View>
        )
      ) : null}
    </>
  );
}
