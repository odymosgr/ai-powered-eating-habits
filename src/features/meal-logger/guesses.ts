import type { ThreadChoice } from "@/lib/data/meal-log";
import { EATEN_AT_KEY, type ParseOutput } from "@/shared/parse-output";

// A chip of the guesses bubble: what the AI understood (spec #10, Guesses).
export type Chip = {
  key: string;
  label: string;
  // Set for an extra: its main item's key.
  parentKey: string | null;
  // What the user said is "stated"; the AI's guess is "new" until the user
  // keeps or drops it, then "kept" or "dropped".
  state: "stated" | "new" | "kept" | "dropped";
  // When it was eaten is corrected through Add more, never dropped.
  canDrop: boolean;
};

// The items, then when, then the context, as the result card groups them.
export function chipsOf(output: ParseOutput, choices: ThreadChoice[]): Chip[] {
  // The latest drop, restore or lock per key wins; answers and skips are
  // about questions.
  const latest = new Map(
    choices
      .filter((choice) => ["drop", "restore", "lock"].includes(choice.kind))
      .map((choice) => [choice.targetKey, choice.kind]),
  );
  const chip = (
    key: string,
    label: string,
    status: "stated" | "inferred",
    parentKey: string | null = null,
  ): Chip => ({
    key,
    label,
    parentKey,
    state:
      status === "stated"
        ? "stated"
        : latest.get(key) === "drop"
          ? "dropped"
          : latest.get(key) === "lock"
            ? "kept"
            : "new",
    canDrop: key !== EATEN_AT_KEY,
  });

  return [
    ...output.items.map((item) =>
      chip(item.key, item.label, item.status, item.parentKey),
    ),
    chip(EATEN_AT_KEY, output.eatenAt.label, output.eatenAt.status),
    ...output.context.map((context) =>
      chip(context.key, context.label, context.status),
    ),
  ];
}

// Shown as dropped: dropped itself, or an extra of a dropped main item, which
// Done leaves out with it.
export function isDropped(chip: Chip, dropped: (key: string) => boolean) {
  return (
    dropped(chip.key) || (chip.parentKey !== null && dropped(chip.parentKey))
  );
}
