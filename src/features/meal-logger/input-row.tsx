import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { colors } from "@/components/ui/theme";

import { styles } from "./styles";

// The database refuses longer words (spec #10).
const MAX_LENGTH = 500;

export function InputRow({
  onSend,
  disabled,
}: {
  onSend: (text: string, options: { onSuccess: () => void }) => void;
  disabled: boolean;
}) {
  const [text, setText] = useState("");
  const words = text.trim();

  return (
    <View style={[styles.inputRow, disabled && styles.dimmed]}>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="Two eggs and toast…"
        placeholderTextColor={colors.placeholder}
        maxLength={MAX_LENGTH}
        editable={!disabled}
        multiline
        style={styles.field}
      />
      {/* The mic is a placeholder until voice input (ticket #20). */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words ? "Send" : "Speak"}
        disabled={disabled || !words}
        onPress={() => onSend(words, { onSuccess: () => setText("") })}
        style={styles.roundButton}
      >
        <Text style={styles.roundButtonText}>{words ? "↑" : "🎤"}</Text>
      </Pressable>
    </View>
  );
}
