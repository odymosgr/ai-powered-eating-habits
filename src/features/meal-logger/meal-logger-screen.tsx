import { type ComponentRef, useRef } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useOpenThread, useSendLogMessage } from "./api";
import { InputRow } from "./input-row";
import { styles } from "./styles";
import { useKeyboardOverlap } from "./use-keyboard-overlap";
import { WaveDots } from "./wave-dots";

export function MealLoggerScreen() {
  const { data: thread, isError } = useOpenThread();
  const sending = useSendLogMessage(thread?.id);
  const insets = useSafeAreaInsets();
  const root = useRef<ComponentRef<typeof View>>(null);
  const keyboardOverlap = useKeyboardOverlap(root);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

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
        <Text style={styles.small}>Today · new meal</Text>
      </View>
      {!thread ? (
        <View style={styles.empty}>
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
          <View style={styles.aiBubble}>
            <Text style={styles.body}>What did you eat?</Text>
          </View>
          {thread.messages.map((message) => (
            <View key={message.id} style={styles.userBubble}>
              <Text style={styles.userText}>{message.text}</Text>
            </View>
          ))}
          {sending.isParsing || thread.parseStatus === "pending" ? (
            <View
              accessible
              accessibilityLabel="Reading your words"
              style={styles.aiBubble}
            >
              <WaveDots />
            </View>
          ) : thread.parseStatus === "failed" ? (
            <View style={styles.aiBubble}>
              <Text style={styles.error}>Couldn&apos;t read that.</Text>
            </View>
          ) : (
            <View style={styles.aiBubble}>
              <Text style={styles.body}>
                Everything important recorded for the meal?
              </Text>
              <Text style={styles.small}>Type or speak below to add more.</Text>
            </View>
          )}
        </ScrollView>
      )}
      {sending.isError ? (
        <Text style={[styles.error, styles.sendError]}>
          Couldn&apos;t save that. Tap Retry.
        </Text>
      ) : null}
      <InputRow
        onSend={sending.send}
        onRetry={sending.retry}
        isPending={sending.isPending || sending.isParsing}
        isFailed={sending.isError}
      />
    </View>
  );
}
