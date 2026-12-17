// Run by the parse Edge Function, and later by the evals, with the LLM passed in.
// Imports carry their .ts extension, which Deno requires.
import {
  checkParseOutput,
  EATEN_AT_QUESTION_KEY,
  PARTS_OF_DAY,
  type ParseOutput,
} from "./parse-output.ts";
import { SYSTEM_PROMPT } from "./parse-prompt.ts";

export type ThreadToParse = {
  // IANA, e.g. Europe/Athens.
  timezone: string;
  messages: { id: string; text: string; sentAt: string }[];
  previousParse: ParseOutput | null;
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

  const checked = checkParseOutput(reply);
  if (!checked.ok) return { outcome: "failed", error: checked.error };
  return { outcome: "parsed", output: withLogTime(checked.output, thread) };
}

function promptFor(thread: ThreadToParse): string {
  const words = thread.messages
    .map((m) => `[sent ${localTime(m.sentAt, thread.timezone)}] ${m.text}`)
    .join("\n");
  // Code adds its question about when afresh to every parse.
  const previous = thread.previousParse
    ? `\n\nThe previous parse of this thread:\n${JSON.stringify({
        ...thread.previousParse,
        questions: thread.previousParse.questions.filter(
          (q) => q.key !== EATEN_AT_QUESTION_KEY,
        ),
      })}`
    : "";
  return `The user's words, oldest first:\n${words}${previous}`;
}

// Only when nothing gives a time does the meal take the log's clock time, as a
// guess (spec #10, When eaten). A part-of-day question leaves it to the answer.
// The guess comes with code's own question about when, which the phone asks
// only if the guess is dropped: skipped, the log time stands.
function withLogTime(output: ParseOutput, thread: ThreadToParse): ParseOutput {
  const { eatenAt } = output;
  const asksWhen = output.questions.some((q) => q.sets === "partOfDay");
  // A re-parse may copy the previous parse's guessed time: still a guess.
  const isGuess = eatenAt.time === null || eatenAt.status === "inferred";
  if (!isGuess || eatenAt.partOfDay !== null || asksWhen) return output;
  const time = localTime(thread.messages[0].sentAt, thread.timezone);
  const today = eatenAt.daysAgo === 0;
  return {
    ...output,
    eatenAt: {
      ...eatenAt,
      status: "inferred",
      time,
      label: today ? "Just now" : `${dayLabel(eatenAt.daysAgo)}, ${time}`,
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

function localTime(instant: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(instant));
}

function dayLabel(daysAgo: number): string {
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return `${daysAgo} days ago`;
}
