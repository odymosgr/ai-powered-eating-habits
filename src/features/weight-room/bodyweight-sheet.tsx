import { useEffect, useState } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";

import { colors } from "@/components/ui/theme";
import type { Bodyweight } from "@/lib/data/bodyweight";
import { longDate } from "@/lib/days";

import { useSaveBodyweightEntryAttempt } from "./api";
import { bodyweightOn, confirmationReasons } from "./bodyweights";
import { styles } from "./styles";

export function BodyweightSheet({
  day,
  bodyweights,
  onClose,
}: {
  day: string;
  bodyweights: Bodyweight[];
  onClose: () => void;
}) {
  const bodyweight = bodyweightOn(bodyweights, day);
  const [text, setText] = useState(
    bodyweight === null ? "" : String(bodyweight),
  );
  // The save waiting on the pop-up, with the reasons it names.
  const [pendingConfirmation, setPendingConfirmation] = useState<{
    weightKg: number | null;
    reasons: string[];
  } | null>(null);
  const { save, isPending, isError } = useSaveBodyweightEntryAttempt();
  const keyboardHeight = useKeyboardHeight();
  const weightKg = parseWeight(text);
  const canSave = weightKg !== null && !isPending;

  function handleSave() {
    if (canSave) ask(weightKg);
  }

  function ask(newWeightKg: number | null) {
    const reasons = confirmationReasons(bodyweights, day, newWeightKg);
    if (reasons.length > 0)
      setPendingConfirmation({ weightKg: newWeightKg, reasons });
    else
      save(
        { day, weightKg: newWeightKg, confirmed: true },
        { onSuccess: onClose },
      );
  }

  function handleAnswer(confirmed: boolean) {
    if (!pendingConfirmation || isPending) return;
    save(
      { day, weightKg: pendingConfirmation.weightKg, confirmed },
      { onSuccess: confirmed ? onClose : () => setPendingConfirmation(null) },
    );
  }

  if (pendingConfirmation) {
    return (
      <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
        <View style={styles.backdropTap} />
        <View style={styles.sheet}>
          {pendingConfirmation.reasons.map((reason) => (
            <Text key={reason} style={styles.reason}>
              {reason}
            </Text>
          ))}
          {isError ? (
            <Text style={styles.error}>{"Couldn't save your bodyweight."}</Text>
          ) : null}
          <View style={styles.answers}>
            <Pressable
              accessibilityRole="button"
              disabled={isPending}
              onPress={() => handleAnswer(false)}
              style={({ pressed }) => [
                styles.button,
                styles.answer,
                styles.secondary,
                (pressed || isPending) && styles.dimmed,
              ]}
            >
              <Text style={styles.secondaryText}>No</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={isPending}
              onPress={() => handleAnswer(true)}
              style={({ pressed }) => [
                styles.button,
                styles.answer,
                (pressed || isPending) && styles.dimmed,
              ]}
            >
              <Text style={styles.buttonText}>Yes</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.backdrop, { paddingBottom: keyboardHeight }]}>
      <Pressable style={styles.backdropTap} onPress={onClose} />
      <View style={styles.sheet}>
        <Text style={styles.sheetTitle}>{longDate(day)}</Text>
        <TextInput
          style={styles.input}
          placeholder="Weight in kg"
          placeholderTextColor={colors.placeholder}
          keyboardType="decimal-pad"
          returnKeyType="done"
          autoFocus
          onSubmitEditing={handleSave}
          value={text}
          onChangeText={setText}
        />
        {isError ? (
          <Text style={styles.error}>{"Couldn't save your bodyweight."}</Text>
        ) : null}
        {bodyweight !== null ? (
          <Pressable
            accessibilityRole="button"
            disabled={isPending}
            onPress={() => ask(null)}
            style={({ pressed }) => [
              styles.button,
              styles.secondary,
              (pressed || isPending) && styles.dimmed,
            ]}
          >
            <Text style={styles.secondaryText}>Clear</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={!canSave}
          onPress={handleSave}
          style={({ pressed }) => [
            styles.button,
            (pressed || !canSave) && styles.dimmed,
          ]}
        >
          <Text style={styles.buttonText}>
            {isPending ? "Saving…" : "Save"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * The open keyboard's height, or 0 while it's closed. With Android's
 * edge-to-edge the window no longer shrinks for the keyboard, so the sheet
 * lifts itself by this much.
 */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    // Android sends only the "Did" events.
    const [show, hide] =
      Platform.OS === "ios"
        ? (["keyboardWillShow", "keyboardWillHide"] as const)
        : (["keyboardDidShow", "keyboardDidHide"] as const);
    const subscriptions = [
      Keyboard.addListener(show, (event) =>
        setHeight(event.endCoordinates.height),
      ),
      Keyboard.addListener(hide, () => setHeight(0)),
    ];
    return () => subscriptions.forEach((s) => s.remove());
  }, []);

  return height;
}

/**
 * The weight typed in `text`, or null when it isn't a number. The range is
 * left to the database's check constraint.
 */
function parseWeight(text: string): number | null {
  // The decimal keypad types a comma in some languages.
  const weightKg = Number(text.replace(",", "."));
  return text.trim() !== "" && Number.isFinite(weightKg) ? weightKg : null;
}
