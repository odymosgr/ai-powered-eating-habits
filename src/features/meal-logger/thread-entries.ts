import { answeredDay, latestReply } from "@/components/ui/meal-answers";
import type { OpenThread, ThreadChoice } from "@/lib/data/meal-log";
import {
  EATEN_AT_KEY,
  EATEN_AT_QUESTION_KEY,
  MAX_QUESTIONS,
  type ParseOutput,
} from "@/shared/parse-output";

// A log takes the first words plus this many Add mores, so one log stays one
// meal; the database refuses more (spec #10, Schema).
export const MAX_ADD_MORES = 5;

export function isLogFull(thread: OpenThread): boolean {
  return thread.messages.length > MAX_ADD_MORES;
}

// The day Done puts the meal on, worked out as Done does
// (private.finish_log_thread): it refuses one outside the week to log.
export function eatenDay(thread: OpenThread): string {
  if (thread.pinnedDay) return thread.pinnedDay;
  const output = thread.parses.find((parse) => parse.isActive)?.output;
  if (!output) return thread.startDay;
  const answerAbout = (sets: Question["sets"]) =>
    output.questions
      .filter((question) => question.sets === sets)
      .map((question) => latestReply(thread.choices, question.key)?.value)
      .find((value) => typeof value === "string");
  if (answerAbout("partOfDay") === "now") return thread.startDay;
  return answeredDay(
    answerAbout("day") ?? String(output.eatenAt.daysAgo),
    thread.startDay,
  );
}

// A chip of the guesses bubble: what the AI understood (spec #10, Guesses).
export type Chip = {
  key: string;
  label: string;
  // Set for an extra: its main item's key.
  parentKey: string | null;
  // What the user said is "stated"; the AI's guess is "new" until the user
  // keeps or drops it, then "kept" or "dropped".
  state: "stated" | "new" | "kept" | "dropped";
};

// The choices about guesses; answers and skips are about questions. Done reads
// the same kinds (supabase/migrations/20261217120000_create_thread_choices.sql).
const GUESS_CHOICE_KINDS: ThreadChoice["kind"][] = ["drop", "restore", "lock"];
const STATE_AFTER = { drop: "dropped", lock: "kept", restore: "new" } as const;

export type Question = ParseOutput["questions"][number];
// The user's answer to a question, or null for a skip.
export type Reply = { value: string | null };

// What the thread shows after each of the user's words, as the user saw it
// (spec #10, UI): the guesses bubble, the questions one at a time, and the
// confirm step of the parse that read them. A guesses bubble shows only chips
// no earlier bubble showed; a question answered earlier isn't asked again. With
// no new guesses there's no bubble, except on a pinned thread, whose words may
// name another day: when it was eaten always shows before Done.
// Only the latest step is interactive; the screen adds the reading dots.
export type ThreadEntry =
  | { kind: "words"; id: string; text: string }
  | { kind: "guesses"; parseId: string; chips: Chip[]; isLatest: boolean }
  | {
      kind: "question";
      parseId: string;
      question: Question;
      // Null until answered or skipped.
      reply: Reply | null;
      isLatest: boolean;
    }
  | { kind: "confirm"; parseId: string; isLatest: boolean };

export function threadEntries(thread: OpenThread): ThreadEntry[] {
  const choices = thread.choices.filter((choice) =>
    GUESS_CHOICE_KINDS.includes(choice.kind),
  );
  const replies = thread.choices.filter(
    (choice) => !GUESS_CHOICE_KINDS.includes(choice.kind),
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
    const hidesDay =
      thread.pinnedDay !== null &&
      chips.some((chip) => chip.key === EATEN_AT_KEY && !shown.has(seen(chip)));

    if (hadNewGuesses || hidesDay) {
      entries.push({
        kind: "guesses",
        parseId: parse.id,
        chips: chips.filter((chip) => isNew(chip) || !shown.has(seen(chip))),
        isLatest: isLast && isCurrent,
      });
      chips.forEach((chip) => shown.add(seen(chip)));
    }
    // Locked or skipped, then the questions. Words added before Lock info skip
    // them; words added before a reply leave the question unanswered.
    if (!isCurrent) {
      const asked = replies.filter((c) => earlierParses.has(c.parseId));
      const timeDropped = chips.some(
        (chip) => chip.key === EATEN_AT_KEY && chip.state === "dropped",
      );
      const questions = questionsToAsk(parse.output, asked, timeDropped);
      const repliesHere = replies.filter((c) => c.parseId === parse.id);
      const waiting = questions.findIndex(
        (question) => !latestReply(repliesHere, question.key),
      );
      const questionsShown =
        waiting === -1 ? questions : questions.slice(0, waiting + 1);
      for (const question of questionsShown) {
        const reply = latestReply(repliesHere, question.key);
        entries.push({
          kind: "question",
          parseId: parse.id,
          question,
          reply: reply ? { value: reply.value } : null,
          isLatest: isLast && !reply,
        });
      }
      if (waiting === -1) {
        entries.push({ kind: "confirm", parseId: parse.id, isLatest: isLast });
      }
    }
    earlierParses.add(parse.id);
  });
  return entries;
}

// A parse's questions not answered or skipped against an earlier parse, up to
// MAX_QUESTIONS per response (spec #10, Questions): keys are stable, so the
// same question keeps its key. The parse is cut to that already; the cap
// holds even if one isn't. Code's question about when is asked only once the
// guessed time is dropped, then first, on top of the cap.
function questionsToAsk(
  output: ParseOutput,
  asked: ThreadChoice[],
  timeDropped: boolean,
) {
  const askedKeys = new Set(asked.map((choice) => choice.targetKey));
  const toAsk = output.questions.filter(
    (question) => !askedKeys.has(question.key),
  );
  const isWhen = (question: Question) => question.key === EATEN_AT_QUESTION_KEY;
  return [
    ...(timeDropped ? toAsk.filter(isWhen) : []),
    ...toAsk.filter((question) => !isWhen(question)).slice(0, MAX_QUESTIONS),
  ];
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
