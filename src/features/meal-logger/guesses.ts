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

// What the thread shows after each of the user's words, as the user saw it
// (spec #10, UI): the guesses bubble and the confirm step of the parse that
// read them. A guesses bubble shows only chips no earlier bubble showed.
// Only the latest step is interactive; the screen adds the reading dots.
export type ThreadEntry =
  | { kind: "words"; id: string; text: string }
  | { kind: "guesses"; parseId: string; chips: Chip[]; isLatest: boolean }
  | { kind: "confirm"; parseId: string; isLatest: boolean };

export function threadEntries(thread: OpenThread): ThreadEntry[] {
  const choices = thread.choices.filter((choice) =>
    GUESS_CHOICE_KINDS.includes(choice.kind),
  );
  const entries: ThreadEntry[] = [];
  const shown = new Set<string>();
  const earlierParses = new Set<string>();

  thread.messages.forEach((message, i) => {
    entries.push({ kind: "words", id: message.id, text: message.text });
    const isLast = i === thread.messages.length - 1;
    const parse = parseAfter(thread, message.id, isLast);
    if (!parse) return;

    const before = choices.filter((c) => earlierParses.has(c.parseId));
    const upTo = choices.filter(
      (c) => earlierParses.has(c.parseId) || c.parseId === parse.id,
    );
    const hadNewGuesses = chipsOf(parse.output, before).some(isNew);
    const chips = chipsOf(parse.output, upTo);
    const isCurrent = chips.some(isNew);

    if (hadNewGuesses) {
      entries.push({
        kind: "guesses",
        parseId: parse.id,
        chips: chips.filter((chip) => isNew(chip) || !shown.has(seen(chip))),
        isLatest: isLast && isCurrent,
      });
      chips.forEach((chip) => shown.add(seen(chip)));
    }
    // Locked or skipped. Words added before Lock info skip it.
    if (!isCurrent) {
      entries.push({ kind: "confirm", parseId: parse.id, isLatest: isLast });
    }
    earlierParses.add(parse.id);
  });
  return entries;
}

// The latest words show their step only once read: just after they're
// saved, the thread is still "parsed" from the earlier words. Earlier words
// show the parse the user chose against, else the last one that read them.
function parseAfter(thread: OpenThread, messageId: string, isLast: boolean) {
  if (isLast) {
    return thread.parseStatus === "parsed"
      ? thread.parses.find(
          (parse) => parse.isActive && parse.messageId === messageId,
        )
      : undefined;
  }
  const read = thread.parses.filter((parse) => parse.messageId === messageId);
  return (
    read.findLast((parse) =>
      thread.choices.some((choice) => choice.parseId === parse.id),
    ) ?? read.at(-1)
  );
}

const isNew = (chip: Chip) => chip.state === "new";
// A chip changed by later words ("3 slices" for "2 slices") shows again.
const seen = (chip: Chip) => `${chip.key}:${chip.label}`;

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
