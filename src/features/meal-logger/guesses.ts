import type { OpenThread, ThreadChoice } from "@/lib/data/meal-log";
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

// The choices about guesses; answers and skips are about questions. Done reads
// the same kinds (supabase/migrations/20261217120000_create_thread_choices.sql).
const GUESS_CHOICE_KINDS: ThreadChoice["kind"][] = ["drop", "restore", "lock"];
const STATE_AFTER = { drop: "dropped", lock: "kept", restore: "new" } as const;

// The guesses step of the thread's active parse: skipped when the AI made no
// new guesses, and once locked, its bubble stays in the thread, read-only.
export function guessesStep(thread: OpenThread) {
  if (!thread.parse) return { chips: [], isCurrent: false, isShown: false };
  const parseId = thread.parse.id;
  const choices = thread.choices.filter((choice) =>
    GUESS_CHOICE_KINDS.includes(choice.kind),
  );
  const chips = chipsOf(thread.parse.output, choices);
  const isCurrent = chips.some((chip) => chip.state === "new");
  return {
    chips,
    isCurrent,
    isShown: isCurrent || choices.some((choice) => choice.parseId === parseId),
  };
}

// The items, then when, then the context, as the result card groups them.
function chipsOf(output: ParseOutput, choices: ThreadChoice[]): Chip[] {
  // The latest choice per key wins.
  const latest = new Map(
    choices.map((choice) => [
      choice.targetKey,
      choice.kind as keyof typeof STATE_AFTER,
    ]),
  );
  const chip = (
    key: string,
    label: string,
    status: "stated" | "inferred",
    parentKey: string | null = null,
  ): Chip => {
    const chosen = latest.get(key);
    return {
      key,
      label,
      parentKey,
      state:
        status === "stated" ? "stated" : chosen ? STATE_AFTER[chosen] : "new",
      canDrop: key !== EATEN_AT_KEY,
    };
  };

  const chips = [
    ...output.items.map((item) =>
      chip(item.key, item.label, item.status, item.parentKey),
    ),
    chip(EATEN_AT_KEY, output.eatenAt.label, output.eatenAt.status),
    ...output.context.map((context) =>
      chip(context.key, context.label, context.status),
    ),
  ];
  // An extra of a dropped main item goes with it, as Done leaves it out: it's
  // no longer a guess to keep or drop.
  const isDroppedKey = (key: string) =>
    chips.some((c) => c.key === key && c.state === "dropped");
  return chips.map((c) =>
    c.state === "new" && isParentDropped(c, isDroppedKey)
      ? { ...c, state: "dropped" }
      : c,
  );
}

export function isParentDropped(
  chip: Chip,
  isDroppedKey: (key: string) => boolean,
) {
  return chip.parentKey !== null && isDroppedKey(chip.parentKey);
}
