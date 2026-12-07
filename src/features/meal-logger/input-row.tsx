import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { colors } from "@/components/ui/theme";

import { styles } from "./styles";
import { useDictation } from "./use-dictation";

// The database refuses longer words (spec #10).
const MAX_LENGTH = 500;

type Options = { onSuccess: () => void };

// After a failed send the words lock until retried, so a retry resends
// exactly what may already have been saved.
export function InputRow({
  onSend,
  onRetry,
  isPending,
  isFailed,
}: {
  onSend: (text: string, options: Options) => void;
  onRetry: (options: Options) => void;
  isPending: boolean;
  isFailed: boolean;
}) {
  const [text, setText] = useState("");
  // The field's maxLength doesn't stop words set from code on every phone.
  const dictation = useDictation(
    (words) => setText(words.slice(0, MAX_LENGTH)),
    MAX_LENGTH,
  );
  const words = text.trim();
  const clear = { onSuccess: () => setText("") };
  const button = isFailed
    ? { label: "Retry", icon: "↻", onPress: () => onRetry(clear) }
    : dictation.isListening
      ? { label: "Stop listening", icon: "■", onPress: dictation.stop }
      : words
        ? { label: "Send", icon: "↑", onPress: () => onSend(words, clear) }
        : { label: "Speak", icon: "🎤", onPress: dictation.start };

  return (
    <>
      {dictation.problem && !text ? (
        <Text style={[styles.error, styles.sendError]}>
          {dictation.problem}
        </Text>
      ) : null}
      <View style={[styles.inputRow, isPending && styles.dimmed]}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Two eggs and toast…"
          placeholderTextColor={colors.placeholder}
          maxLength={MAX_LENGTH}
          editable={!isPending && !isFailed && !dictation.isListening}
          multiline
          style={styles.field}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={button.label}
          disabled={isPending}
          onPress={button.onPress}
          style={styles.roundButton}
        >
          <Text style={styles.roundButtonText}>{button.icon}</Text>
        </Pressable>
      </View>
    </>
  );
}
