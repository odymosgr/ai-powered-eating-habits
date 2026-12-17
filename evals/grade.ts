import type { GradingResult } from "promptfoo";

import { mealTotals } from "../src/shared/meal-nutrition.ts";
import type { ParseOutput } from "../src/shared/parse-output.ts";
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
  return checks;
}

// Where the parse puts the meal: its part of the day, the band of its clock
// time, or a question asking when.
function partOfDayOf(output: ParseOutput): PartOfDay | "asked" | null {
  if (output.questions.some((q) => q.sets === "partOfDay")) return "asked";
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
