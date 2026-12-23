// Run by the parse Edge Function, and later by the evals, with the LLM passed in.
// Imports carry their .ts extension, which Deno requires.
import { localDay, localTime } from "./local-day.ts";
import {
  checkParseOutput,
  isCodeOwned,
  EATEN_AT_DAY_QUESTION_KEY,
  EATEN_AT_KEY,
  EATEN_AT_QUESTION_KEY,
  PARTS_OF_DAY,
  type ParseOutput,
} from "./parse-output.ts";
import { SYSTEM_PROMPT } from "./parse-prompt.ts";
import { PART_OF_DAY_LABELS } from "./part-of-day.ts";
import type { ReplacedMeal } from "./replaced-meal.ts";

export type ThreadToParse = {
  // IANA, e.g. Europe/Athens.
  timezone: string;
  // The day the user logs the meal for, "YYYY-MM-DD"; it beats the words. Null
  // when the words say the day.
  pinnedDay: string | null;
  // The meal this one replaces, on the pinned day; null for any other log.
  replacedMeal: ReplacedMeal | null;
  messages: { id: string; text: string; sentAt: string }[];
  previousParse: ParseOutput | null;
  // The user's choices on earlier parses, oldest first: the latest per key wins.
  choices: ThreadChoice[];
};

export type ThreadChoice = {
  kind: "drop" | "restore" | "lock" | "answer" | "skip";
  targetKey: string;
  // The answer picked; only an answer has one.
  value: string | null;
};

// Answers in the parse output shape, or throws.
export type Llm = (request: {
  system: string;
  prompt: string;
}) => Promise<unknown>;

export type ParseResult =
  | { outcome: "parsed"; output: ParseOutput }
  | { outcome: "failed"; error: string };

export async function parseThread(
  thread: ThreadToParse,
  llm: Llm,
): Promise<ParseResult> {
  let reply: unknown;
  try {
    reply = await llm({ system: SYSTEM_PROMPT, prompt: promptFor(thread) });
  } catch (error) {
    return { outcome: "failed", error: String(error) };
  }

  const replies = latestReplies(thread.choices);
  const checked = checkParseOutput(reply, {
    replied: new Set(replies.keys()),
    isPinned: thread.pinnedDay !== null,
    replaced: thread.replacedMeal,
  });
  if (!checked.ok) return { outcome: "failed", error: checked.error };
  const output = withAnswersKept(
    withPinnedDay(checked.output, thread),
    thread,
    replies,
  );
  return { outcome: "parsed", output: withLogTime(output, thread) };
}

type Question = ParseOutput["questions"][number];

// The latest answer or skip per question key.
function latestReplies(choices: ThreadChoice[]) {
  return new Map(
    choices
      .filter((choice) => choice.kind === "answer" || choice.kind === "skip")
      .map((choice) => [choice.targetKey, choice.value]),
  );
}

// An answer stands until new words say otherwise (#19). Done reads only the
// active parse's questions, so an answered question stays in it, whether the
// AI kept it or code brings it back, as long as what its answer sets is
// unchanged since the previous parse: had the new words changed it, they win.
// Place, company and day are code's, asked afresh under fixed keys.
function withAnswersKept(
  output: ParseOutput,
  thread: ThreadToParse,
  replies: Map<string, string | null>,
): ParseOutput {
  const previous = thread.previousParse;
  if (!previous) return output;
  const item = (parse: ParseOutput, key: string | null) =>
    parse.items.find((i) => i.key === key);
  const unchanged = (question: Question) => {
    switch (question.sets) {
      case "quantity":
      case "portion": {
        const field = question.sets;
        const before = item(previous, question.itemKey)?.amount[field];
        const after = item(output, question.itemKey)?.amount[field];
        return after !== undefined && after === before;
      }
      case "partOfDay": {
        const { daysAgo, time, partOfDay } = output.eatenAt;
        const was = previous.eatenAt;
        return (
          daysAgo === was.daysAgo &&
          time === was.time &&
          partOfDay === was.partOfDay &&
          !output.questions.some(
            (q) => q.sets === "partOfDay" && q.key !== question.key,
          )
        );
      }
      case "place":
      case "company":
      case "day":
        return true;
      case null:
        return question.itemKey === null || !!item(output, question.itemKey);
    }
  };
  const isAnswered = (question: Question) =>
    typeof replies.get(question.key) === "string";

  const questions = output.questions.filter(
    (question) => !isAnswered(question) || unchanged(question),
  );
  const taken = new Set(allKeys(output));
  const comeBack = previous.questions.filter(
    (question) =>
      isAnswered(question) &&
      question.key !== EATEN_AT_QUESTION_KEY &&
      !isCodeOwned(question) &&
      !taken.has(question.key) &&
      unchanged(question),
  );
  return { ...output, questions: [...questions, ...comeBack] };
}

function allKeys(output: ParseOutput): string[] {
  return [
    EATEN_AT_KEY,
    ...output.items.map((item) => item.key),
    ...output.context.map((chip) => chip.key),
    ...output.questions.map((question) => question.key),
  ];
}

// Done puts a pinned thread's meal on its pinned day, so the parse says the
// same: its days-ago and its label name that day, and only today can be "now".
function withPinnedDay(
  output: ParseOutput,
  { pinnedDay, messages, timezone }: ThreadToParse,
): ParseOutput {
  if (!pinnedDay) return output;
  const { eatenAt } = output;
  const daysAgo = daysBetween(
    pinnedDay,
    localDay(messages[0].sentAt, timezone),
  );
  const when =
    eatenAt.time ??
    (eatenAt.partOfDay && PART_OF_DAY_LABELS[eatenAt.partOfDay]);
  return {
    ...output,
    eatenAt: { ...eatenAt, daysAgo, label: pinnedLabel(pinnedDay, when) },
    questions:
      daysAgo === 0 ? output.questions : output.questions.map(withoutNow),
  };
}

function withoutNow(question: Question): Question {
  if (question.sets !== "partOfDay") return question;
  const answers = question.answers.filter((answer) => answer !== "now");
  return {
    ...question,
    answers: answers.length > 0 ? answers : [...PARTS_OF_DAY],
  };
}

// "Thu · Evening"
function pinnedLabel(pinnedDay: string, when: string | null): string {
  const weekday = formatDay(pinnedDay, { weekday: "short" });
  return when ? `${weekday} · ${when}` : weekday;
}

function promptFor(thread: ThreadToParse): string {
  const words = thread.messages
    .map((m) => `[sent ${localTime(m.sentAt, thread.timezone)}] ${m.text}`)
    .join("\n");
  // Code adds its questions about when afresh to every parse.
  const previous = thread.previousParse
    ? `\n\nThe previous parse of this thread:\n${JSON.stringify({
        ...thread.previousParse,
        questions: thread.previousParse.questions.filter(
          (q) =>
            q.key !== EATEN_AT_QUESTION_KEY &&
            q.key !== EATEN_AT_DAY_QUESTION_KEY,
        ),
      })}\n\nThe user's choices on it, the latest per key:\n${JSON.stringify(
        choicesFor(thread.choices, thread.previousParse),
      )}`
    : "";
  const pinned = thread.pinnedDay
    ? `The user logs this meal for ${formatDay(thread.pinnedDay, {
        weekday: "long",
        month: "long",
        day: "numeric",
      })}.\n\n`
    : "";
  return `${pinned}${replacedFacts(thread.replacedMeal)}The user's words, oldest first:\n${words}${previous}`;
}

function replacedFacts(replaced: ReplacedMeal | null): string {
  if (!replaced) return "";
  const { time, partOfDay, place, company } = replaced;
  const facts = [
    `Time: ${partOfDay ? PART_OF_DAY_LABELS[partOfDay] : time}`,
    ...(place ? [`Place: ${place}`] : []),
    ...(company ? [`Company: ${company}`] : []),
  ];
  return `It replaces a meal they logged before, whose facts are:\n${facts.join("\n")}\n\n`;
}

const CHOICE_WORDS = {
  drop: "dropped",
  lock: "kept",
  answer: "answered",
  skip: "skipped",
} as const;

// A restored guess is undecided again, as if never chosen. Choices are the
// user's input, so only those about what the previous parse holds go to the
// LLM: that caps their count.
function choicesFor(choices: ThreadChoice[], previous: ParseOutput) {
  const keys = new Set(allKeys(previous));
  const latest = new Map(choices.map((choice) => [choice.targetKey, choice]));
  return [...latest.values()].flatMap(({ kind, targetKey, value }) =>
    kind === "restore" || !keys.has(targetKey)
      ? []
      : [
          {
            key: targetKey,
            choice: CHOICE_WORDS[kind],
            ...(kind === "answer" ? { answer: value } : {}),
          },
        ],
  );
}

// Only when nothing gives a time does the meal take the log's clock time, as a
// guess (spec #10, When eaten). A part-of-day question leaves it to the answer.
// The guess comes with code's own question about when, which the phone asks
// only if the guess is dropped: skipped, the log time stands. While code asks
// for the day, the guess names only the time.
function withLogTime(output: ParseOutput, thread: ThreadToParse): ParseOutput {
  const { eatenAt } = output;
  const asksWhen = output.questions.some((q) => q.sets === "partOfDay");
  // A re-parse may copy the previous parse's guessed time: still a guess.
  const isGuess = eatenAt.time === null || eatenAt.status === "inferred";
  if (!isGuess || eatenAt.partOfDay !== null || asksWhen) return output;
  const time = localTime(thread.messages[0].sentAt, thread.timezone);
  const today = eatenAt.daysAgo === 0;
  const asksDay = output.questions.some((q) => q.sets === "day");
  return {
    ...output,
    eatenAt: {
      ...eatenAt,
      status: "inferred",
      time,
      label: today
        ? "Just now"
        : thread.pinnedDay
          ? pinnedLabel(thread.pinnedDay, time)
          : asksDay
            ? `At ${time}`
            : `${dayLabel(eatenAt.daysAgo)}, ${time}`,
    },
    questions: [
      ...output.questions,
      {
        key: EATEN_AT_QUESTION_KEY,
        text: "When did you eat this?",
        itemKey: null,
        sets: "partOfDay",
        answers: [...(today ? ["now"] : []), ...PARTS_OF_DAY],
      },
    ],
  };
}

// Days as strings parse as midnight UTC, so UTC reads them back unshifted.
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-US", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(day));
}

function dayLabel(daysAgo: number): string {
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${daysAgo} days ago`;
}
