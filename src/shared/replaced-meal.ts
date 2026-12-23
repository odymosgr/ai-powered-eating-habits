// What a replacement keeps of the meal it replaces (spec #38): its time, place
// and company, unless the new words say otherwise.
// Imports carry their .ts extension, which Deno requires.
import { contextWords } from "./context-words.ts";
import type { ParseOutput } from "./parse-output.ts";
import type { PartOfDay } from "./part-of-day.ts";

export type ReplacedMeal = {
  // "HH:MM" on the meal's own clock.
  time: string;
  // Only when the time came from it.
  partOfDay: PartOfDay | null;
  // Chip texts, e.g. "At work"; null when the meal has none.
  place: string | null;
  company: string | null;
};

// Where a logged meal was eaten, or with whom, as its card shows it: the answer
// to code's question, else the chip, unless it's a guess the user dropped. The
// choices are oldest first. Words that state it leave no question to answer.
export function contextLabel(
  kind: "place" | "company",
  { context, questions }: Pick<ParseOutput, "context" | "questions">,
  choices: { kind: string; targetKey: string; value: string | null }[],
): string | null {
  const latest = (key: string, kinds: string[]) =>
    choices.findLast(
      (choice) => choice.targetKey === key && kinds.includes(choice.kind),
    );
  const question = questions.find((q) => q.sets === kind);
  const answer = question && latest(question.key, ["answer", "skip"])?.value;
  if (answer && question.answers.includes(answer)) {
    return contextWords(kind, answer)?.chip ?? null;
  }
  const chip = context.find((c) => c.kind === kind);
  if (!chip) return null;
  const isDropped =
    chip.status === "inferred" &&
    latest(chip.key, ["drop", "restore", "lock"])?.kind === "drop";
  return isDropped ? null : chip.label;
}
