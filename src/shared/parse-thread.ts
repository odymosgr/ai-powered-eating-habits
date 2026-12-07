// Run by the parse Edge Function, and later by the evals, with the LLM passed in.
// Imports carry their .ts extension, which Deno requires.
import { checkParseOutput, type ParseOutput } from "./parse-output.ts";
import { SYSTEM_PROMPT } from "./parse-prompt.ts";

export type ThreadToParse = {
  // The thread's IANA timezone, e.g. Europe/Athens.
  timezone: string;
  messages: { id: string; text: string; sentAt: string }[];
  // The thread's active parse, if an earlier one succeeded.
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
  const previous = thread.previousParse
    ? `\n\nThe previous parse of this thread:\n${JSON.stringify(thread.previousParse)}`
    : "";
  return `The user's words, oldest first:\n${words}${previous}`;
}

// Only when nothing gives a time does the meal take the log's clock time
// (spec #10, When eaten). A part-of-day question leaves it to the answer.
function withLogTime(output: ParseOutput, thread: ThreadToParse): ParseOutput {
  const { eatenAt } = output;
  const asksWhen = output.questions.some((q) => q.sets === "partOfDay");
  if (eatenAt.time !== null || eatenAt.partOfDay !== null || asksWhen) {
    return output;
  }
  const time = localTime(thread.messages[0].sentAt, thread.timezone);
  return {
    ...output,
    eatenAt: {
      ...eatenAt,
      time,
      label: `${dayLabel(eatenAt.daysAgo)}, ${time}`,
    },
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
