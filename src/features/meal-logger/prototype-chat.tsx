// PROTOTYPE, throwaway. The chat (variant A), with the round-2 changes. Its
// options are what the variants disagree on: the Skip button and where the
// result shows up.
import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { colors, fontSizes } from "@/components/ui/theme";

import {
  SAMPLE_MORE,
  SAMPLE_WORDS,
  type FakeThread,
  type Question,
  type ThreadEvent,
} from "./prototype-thread";
import { ResultView } from "./prototype-result";
import { Button, ChipPill, Composer, WaveDots, ui } from "./prototype-ui";

export type ChatOptions = {
  skip: "pill" | "arrow" | "dashed";
  result: "swap-below" | "inline-below" | "swap-above";
};

export function Chat({
  thread,
  options,
}: {
  thread: FakeThread;
  options: ChatOptions;
}) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const isEmpty = thread.events.length === 0;
  const isResult = thread.step === "result";
  const swapped = isResult && options.result !== "inline-below";
  const canType = thread.step === "say" || thread.step === "confirm";

  return (
    <View style={styles.screen}>
      {!isResult ? (
        <View style={styles.topBar}>
          <Text style={ui.small}>Today · new meal</Text>
          {!isEmpty ? (
            <Button label="Start over" kind="link" onPress={thread.startOver} />
          ) : null}
        </View>
      ) : null}
      {swapped ? (
        <FadeIn>
          <ScrollView
            style={styles.resultScreen}
            contentContainerStyle={styles.resultContent}
          >
            <ResultView thread={thread} />
          </ScrollView>
        </FadeIn>
      ) : (
        <ScrollView
          ref={scroll}
          contentContainerStyle={[styles.thread, isEmpty && styles.emptyGrow]}
          onContentSizeChange={() => scroll.current?.scrollToEnd()}
        >
          {isEmpty && thread.step === "say" ? (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>What did you eat?</Text>
              <Text style={ui.muted}>
                Tap the mic and say it in one sentence
              </Text>
            </View>
          ) : (
            <AiBubble>
              <Text style={ui.body}>What did you eat?</Text>
            </AiBubble>
          )}
          {thread.events.map((event, i) => (
            <EventView
              key={i}
              event={event}
              thread={thread}
              options={options}
              isLast={i === thread.events.length - 1}
            />
          ))}
          {thread.step === "parsing" ? (
            <AiBubble>
              <View style={styles.typing}>
                <WaveDots size={8} gap={8} lift={5} />
              </View>
            </AiBubble>
          ) : null}
        </ScrollView>
      )}
      {isResult ? (
        <View style={styles.footer}>
          <Button label="Log another meal" onPress={thread.startOver} />
        </View>
      ) : (
        <Composer
          placeholder={
            thread.step === "confirm" ? "Add more…" : "Two eggs and toast…"
          }
          sample={isEmpty ? SAMPLE_WORDS : SAMPLE_MORE}
          onSend={thread.send}
          disabled={!canType}
        />
      )}
    </View>
  );
}

function EventView({
  event,
  thread,
  options,
  isLast,
}: {
  event: ThreadEvent;
  thread: FakeThread;
  options: ChatOptions;
  isLast: boolean;
}) {
  if (event.type === "user") {
    return (
      <View style={styles.userBubble}>
        <Text style={styles.userText}>{event.text}</Text>
      </View>
    );
  }
  if (event.type === "guesses") {
    return (
      <AiBubble>
        <Text style={ui.body}>Here&apos;s what I understood:</Text>
        <View style={ui.chips}>
          {thread.chips.map((c) => (
            <ChipPill
              key={c.id}
              chip={c}
              onToggle={isLast ? () => thread.toggleDrop(c.id) : undefined}
            />
          ))}
        </View>
        {isLast ? (
          <>
            <Text style={ui.small}>Dashed: my guess. Tap × to drop it.</Text>
            <Button label="Lock info ✓" onPress={thread.lockInfo} />
          </>
        ) : null}
      </AiBubble>
    );
  }
  if (event.type === "question") {
    const q = thread.questions.find((x) => x.id === event.questionId);
    if (!q) return null;
    return (
      <>
        <AiBubble>
          <Text style={ui.body}>{q.text}</Text>
          {isLast ? (
            <Answers question={q} thread={thread} skip={options.skip} />
          ) : null}
        </AiBubble>
        {!isLast ? (
          <View style={[styles.userBubble, !q.answer && styles.skippedBubble]}>
            <Text style={[styles.userText, !q.answer && styles.skippedText]}>
              {q.answer ?? "Skipped"}
            </Text>
          </View>
        ) : null}
      </>
    );
  }
  if (event.type === "confirm") {
    const finalizing = thread.step === "finalizing";
    const active = isLast && (thread.step === "confirm" || finalizing);
    return (
      <AiBubble>
        <Text style={ui.body}>Everything important recorded for the meal?</Text>
        {active ? (
          <>
            {!finalizing ? (
              <Text style={ui.small}>Type or speak below to add more.</Text>
            ) : null}
            <DoneButton finalizing={finalizing} onPress={thread.done} />
          </>
        ) : null}
      </AiBubble>
    );
  }
  if (options.result === "inline-below") {
    return <ResultView thread={thread} />;
  }
  return null;
}

function Answers({
  question,
  thread,
  skip,
}: {
  question: Question;
  thread: FakeThread;
  skip: ChatOptions["skip"];
}) {
  const answerButtons = question.answers.map((a) => (
    <Pressable
      key={a}
      accessibilityRole="button"
      accessibilityLabel={a}
      onPress={() => thread.answer(question.id, a)}
      style={styles.answer}
    >
      <Text style={styles.answerText}>{a}</Text>
    </Pressable>
  ));
  const onSkip = () => thread.answer(question.id, null);

  if (skip === "pill") {
    return (
      <View style={ui.chips}>
        {answerButtons}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skip"
          onPress={onSkip}
          style={[styles.answer, styles.skipPill]}
        >
          <Text style={styles.skipPillText}>Skip</Text>
        </Pressable>
      </View>
    );
  }
  if (skip === "arrow") {
    return (
      <>
        <View style={ui.chips}>{answerButtons}</View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Skip"
          onPress={onSkip}
          style={styles.skipArrow}
        >
          <Text style={styles.skipArrowText}>Skip →</Text>
        </Pressable>
      </>
    );
  }
  return (
    <>
      <View style={ui.chips}>{answerButtons}</View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Skip this question"
        onPress={onSkip}
        style={styles.skipDashed}
      >
        <Text style={styles.skipDashedText}>Skip this question</Text>
      </Pressable>
    </>
  );
}

function DoneButton({
  finalizing,
  onPress,
}: {
  finalizing: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Done"
      disabled={finalizing}
      onPress={onPress}
      style={[ui.primary, finalizing && styles.doneSoft]}
    >
      {finalizing ? (
        <WaveDots size={12} gap={14} lift={7} color={colors.primary} />
      ) : (
        <Text style={ui.primaryText}>Done ✓</Text>
      )}
    </Pressable>
  );
}

function FadeIn({ children }: { children: React.ReactNode }) {
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.timing(opacity, {
      toValue: 1,
      duration: 350,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [opacity]);
  return <Animated.View style={{ flex: 1, opacity }}>{children}</Animated.View>;
}

function AiBubble({ children }: { children: React.ReactNode }) {
  return <View style={styles.aiBubble}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    minHeight: 40,
  },
  thread: { padding: 16, gap: 12, paddingBottom: 24 },
  emptyGrow: { flexGrow: 1 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  emptyTitle: { fontSize: 26, fontWeight: "700", color: colors.text },
  resultContent: { flexGrow: 1, padding: 16, paddingTop: 24 },
  resultScreen: { flex: 1, backgroundColor: "#f6f7fa" },
  aiBubble: {
    alignSelf: "flex-start",
    maxWidth: "90%",
    gap: 10,
    padding: 14,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    backgroundColor: "#f1f3f7",
  },
  typing: { paddingHorizontal: 8, paddingVertical: 4 },
  userBubble: {
    alignSelf: "flex-end",
    maxWidth: "80%",
    padding: 12,
    borderRadius: 16,
    borderTopRightRadius: 4,
    backgroundColor: colors.primary,
  },
  userText: { fontSize: fontSizes.body, color: colors.onPrimary },
  skippedBubble: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  skippedText: { color: colors.muted, fontStyle: "italic" },
  answer: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 21,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  answerText: {
    fontSize: fontSizes.body,
    fontWeight: "600",
    color: colors.primary,
  },
  skipPill: {
    borderStyle: "dashed",
    borderColor: colors.readOnly,
  },
  skipPillText: { fontSize: fontSizes.body, color: colors.muted },
  skipArrow: { alignSelf: "flex-end", paddingVertical: 6, paddingLeft: 24 },
  skipArrowText: {
    fontSize: fontSizes.body,
    fontWeight: "600",
    color: colors.muted,
  },
  skipDashed: {
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.readOnly,
    alignItems: "center",
    justifyContent: "center",
  },
  skipDashedText: { fontSize: fontSizes.body, color: colors.muted },
  doneSoft: { backgroundColor: colors.fill },
  footer: {
    padding: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
});
