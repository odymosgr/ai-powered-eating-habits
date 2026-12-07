import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { colors } from "@/components/ui/theme";

import { styles } from "./styles";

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
  const words = text.trim();
  const clear = { onSuccess: () => setText("") };
  const button = isFailed
    ? { label: "Retry", icon: "↻", onPress: () => onRetry(clear) }
    : words
      ? { label: "Send", icon: "↑", onPress: () => onSend(words, clear) }
      : // The mic is a placeholder until voice input (ticket #20).
        { label: "Speak", icon: "🎤", onPress: undefined };

  return (
    <View style={[styles.inputRow, isPending && styles.dimmed]}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Two eggs and toast…"
        placeholderTextColor={colors.placeholder}
        maxLength={MAX_LENGTH}
        editable={!isPending && !isFailed}
        multiline
        style={styles.field}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={button.label}
        disabled={isPending || !button.onPress}
        onPress={button.onPress}
        style={styles.roundButton}
      >
        <Text style={styles.roundButtonText}>{button.icon}</Text>
      </Pressable>
    </View>
  );
}
