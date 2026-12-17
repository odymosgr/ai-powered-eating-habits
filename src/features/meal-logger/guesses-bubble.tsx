import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { colors } from "@/components/ui/theme";

import { useLockInfo } from "./api";
import { type Chip, isDropped } from "./guesses";
import { styles } from "./styles";
import { WaveDots } from "./wave-dots";

// What the AI understood, as chips: solid for what the user said, dashed for
// its guesses (spec #10, UI). Interactive only while it's the latest bubble.
export function GuessesBubble({
  threadId,
  parseId,
  chips,
  isLatest,
}: {
  threadId: string;
  parseId: string;
  chips: Chip[];
  isLatest: boolean;
}) {
  // Drops stay on the phone until Lock info saves them all as one.
  const [droppedNow, setDroppedNow] = useState<ReadonlySet<string>>(new Set());
  const locking = useLockInfo(threadId, parseId);
  const stateOf = new Map(chips.map((chip) => [chip.key, chip.state]));
  const dropped = (key: string) =>
    droppedNow.has(key) || stateOf.get(key) === "dropped";
  const newGuesses = chips.filter((chip) => chip.state === "new");

  function toggle(key: string) {
    const next = new Set(droppedNow);
    if (!next.delete(key)) next.add(key);
    setDroppedNow(next);
  }

  function lockInfo() {
    locking.lock({
      dropped: newGuesses
        .filter((chip) => droppedNow.has(chip.key))
        .map((chip) => chip.key),
      kept: newGuesses
        .filter((chip) => !droppedNow.has(chip.key))
        .map((chip) => chip.key),
    });
  }

  return (
    <View style={styles.aiBubble}>
      <Text style={styles.body}>Here&apos;s what I understood:</Text>
      <View style={styles.chips}>
        {chips.map((chip) => {
          const isOff = isDropped(chip, dropped);
          const isGuess = chip.state === "new" && !isOff;
          const canToggle =
            isLatest &&
            !locking.isLocking &&
            chip.state === "new" &&
            chip.canDrop &&
            !(chip.parentKey !== null && dropped(chip.parentKey));
          const look = [
            styles.chip,
            isGuess && styles.guessChip,
            isOff && styles.droppedChip,
          ];
          const text = (
            <Text style={[styles.chipText, isOff && styles.droppedChipText]}>
              {chip.label}
              {canToggle ? (isOff ? "  ↺" : "  ×") : ""}
            </Text>
          );
          return canToggle ? (
            <Pressable
              key={chip.key}
              accessibilityRole="button"
              accessibilityLabel={`${isOff ? "Restore" : "Drop"} ${chip.label}`}
              onPress={() => toggle(chip.key)}
              style={look}
            >
              {text}
            </Pressable>
          ) : (
            <View key={chip.key} style={look}>
              {text}
            </View>
          );
        })}
      </View>
      {isLatest ? (
        <>
          <Text style={styles.small}>Dashed: my guess. Tap × to drop it.</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Lock info"
            accessibilityState={{
              busy: locking.isLocking,
              disabled: locking.isLocking,
            }}
            disabled={locking.isLocking}
            onPress={lockInfo}
            style={[
              styles.primaryButton,
              locking.isLocking && styles.primaryButtonBusy,
            ]}
          >
            {locking.isLocking ? (
              <WaveDots color={colors.primary} />
            ) : (
              <Text style={styles.primaryButtonText}>Lock info ✓</Text>
            )}
          </Pressable>
          {locking.isError ? (
            <Text style={styles.error}>
              Couldn&apos;t save that. Tap Lock info to try again.
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
