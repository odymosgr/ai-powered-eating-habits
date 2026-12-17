import type { GradingResult } from "promptfoo";

import { mealTotals } from "../src/shared/meal-nutrition.ts";
import {
  EATEN_AT_QUESTION_KEY,
  type ParseOutput,
} from "../src/shared/parse-output.ts";
import type { ParseResult } from "../src/shared/parse-thread.ts";
import { partOfDay, type PartOfDay } from "../src/shared/part-of-day.ts";

type Range = [min: number, max: number];

export type Expected = {
  // Every meal item, extras included.
  items: Range;
  // "asked": the words hint at another time, so the parse asks when.
  partOfDay: PartOfDay | "asked";
  kcal: Range;
  // Add more: each key of the previous parse, and a word its item's name must
  // still hold, so the key stays on the same thing.
  keepsKeys?: Record<string, string>;
  // Foods whose amount the words don't give, each a word its item's name
  // holds: their chip shows no number, and a question asks how much.
  asksAmountOf?: string[];
};

// Grades one parse by code: no LLM judges another (spec #10, Testing Decisions).
export function gradeParse(
  result: ParseResult,
  expected: Expected,
): GradingResult {
  const checks =
    result.outcome === "parsed"
      ? [
          check("schema", true, "the parse passed the schema and code checks"),
          ...checksOf(result.output, expected),
        ]
      : [check("schema", false, `failed parse: ${result.error}`)];

  const passed = checks.filter((c) => c.pass).length;
  return {
    pass: passed === checks.length,
    score: passed / checks.length,
    reason:
      checks
        .filter((c) => !c.pass)
        .map((c) => c.reason)
        .join("; ") || "all checks passed",
    componentResults: checks,
  };
}

function checksOf(output: ParseOutput, expected: Expected): GradingResult[] {
  const items = output.items.length;
  const kcal = Math.round(
    mealTotals(
      output.items.map((item) => ({
        ...item.amount,
        nutrition: item.nutrition,
      })),
    ).kcal,
  );
  const part = partOfDayOf(output);
  const checks = [
    check(
      "items",
      within(items, expected.items),
      `${items} items, expected ${rangeText(expected.items)}`,
    ),
    check(
      "partOfDay",
      part === expected.partOfDay,
      `part of the day ${part}, expected ${expected.partOfDay}`,
    ),
    check(
      "kcal",
      within(kcal, expected.kcal),
      `${kcal} kcal, expected ${rangeText(expected.kcal)}`,
    ),
  ];
  if (expected.keepsKeys) {
    const names = new Map(output.items.map((item) => [item.key, item.name]));
    const lost = Object.entries(expected.keepsKeys)
      .filter(([key, word]) => !names.get(key)?.toLowerCase().includes(word))
      .map(([key]) => key);
    checks.push(
      check(
        "keys",
        lost.length === 0,
        lost.length === 0
          ? "previous keys reused"
          : `previous keys lost or moved: ${lost.join(", ")}`,
      ),
    );
  }
  if (expected.asksAmountOf)
    checks.push(amountsCheck(output, expected.asksAmountOf));
  return checks;
}

const NUMBER =
  /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|a couple)\b/i;

function amountsCheck(output: ParseOutput, words: string[]): GradingResult {
  const problems = words.flatMap((word) => {
    const items = output.items.filter((item) =>
      item.name.toLowerCase().includes(word),
    );
    const shown = items
      .filter((item) => NUMBER.test(item.label))
      .map((item) => `"${item.label}" shows an amount the words don't give`);
    const asked = output.questions.some(
      (q) =>
        (q.sets === "quantity" || q.sets === "portion") &&
        items.some((item) => item.key === q.itemKey),
    );
    return asked ? shown : [...shown, `nothing asks how much ${word}`];
  });
  return check(
    "amounts",
    problems.length === 0,
    problems.length === 0
      ? "unstated amounts asked, not shown"
      : problems.join("; "),
  );
}

// Where the parse puts the meal: its part of the day, the band of its clock
// time, or the AI's question asking when (code's is asked only after a drop).
function partOfDayOf(output: ParseOutput): PartOfDay | "asked" | null {
  const asksWhen = output.questions.some(
    (q) => q.sets === "partOfDay" && q.key !== EATEN_AT_QUESTION_KEY,
  );
  if (asksWhen) return "asked";
  const { eatenAt } = output;
  if (eatenAt.partOfDay !== null) return eatenAt.partOfDay;
  if (eatenAt.time === null) return null;
  // The parse gives a local "HH:MM": read as a UTC clock, it keeps its hour.
  return partOfDay(new Date(`2000-01-01T${eatenAt.time}:00Z`), "UTC");
}

function check(name: string, pass: boolean, reason: string): GradingResult {
  return {
    pass,
    score: pass ? 1 : 0,
    reason: `${name}: ${reason}`,
    namedScores: { [name]: pass ? 1 : 0 },
  };
}

function within(value: number, [min, max]: Range): boolean {
  return value >= min && value <= max;
}

function rangeText([min, max]: Range): string {
  return min === max ? `${min}` : `${min}–${max}`;
}

// promptfoo's entry point: each case's metadata carries its expectations.
export function assertParse(
  output: ParseResult | string,
  context: { test: { metadata: { expected: Expected } } },
): GradingResult {
  const result = typeof output === "string" ? JSON.parse(output) : output;
  return gradeParse(result, context.test.metadata.expected);
}
