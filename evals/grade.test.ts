import type { ParseOutput } from "../src/shared/parse-output.ts";

import { gradeParse } from "./grade.ts";

// 2 eggs (156 kcal) and toast with butter (160 + 36), logged at 08:12.
function breakfast(): ParseOutput {
  return {
    mealName: "Breakfast",
    occasion: "meal",
    eatenAt: {
      label: "Just now",
      status: "inferred",
      daysAgo: 0,
      time: "08:12",
      partOfDay: null,
    },
    items: [
      {
        key: "eggs",
        parentKey: null,
        name: "Egg",
        label: "2 eggs",
        status: "stated",
        amount: { quantity: 2, unit: "egg", portion: null },
        nutrition: { kcal: 78, proteinG: 6.3, carbsG: 0.6, fatG: 5.3 },
      },
      {
        key: "toast",
        parentKey: null,
        name: "Toast",
        label: "2 slices of toast",
        status: "stated",
        amount: { quantity: 2, unit: "slice", portion: null },
        nutrition: { kcal: 80, proteinG: 3, carbsG: 15, fatG: 1 },
      },
      {
        key: "butter",
        parentKey: "toast",
        name: "Butter",
        label: "Butter",
        status: "inferred",
        amount: { quantity: 1, unit: "pat", portion: "normal" },
        nutrition: { kcal: 36, proteinG: 0, carbsG: 0, fatG: 4.1 },
      },
    ],
    context: [],
    questions: [],
  };
}

const expected = {
  items: [2, 3] as [number, number],
  partOfDay: "morning" as const,
  kcal: [300, 450] as [number, number],
};

test("a parse that meets every expectation passes", () => {
  const grade = gradeParse(
    { outcome: "parsed", output: breakfast() },
    expected,
  );

  expect(grade.pass).toBe(true);
  expect(grade.score).toBe(1);
});

test("code's question about a guessed time doesn't count as asking when", () => {
  const output = breakfast();
  output.questions = [
    {
      key: "eaten-at-when",
      text: "When did you eat this?",
      itemKey: null,
      sets: "partOfDay",
      answers: ["now", "morning", "lunchtime"],
    },
  ];

  const grade = gradeParse({ outcome: "parsed", output }, expected);

  expect(grade.pass).toBe(true);
});

test("a failed parse fails, with its error as the reason", () => {
  const grade = gradeParse(
    { outcome: "failed", error: 'duplicate key "eggs"' },
    expected,
  );

  expect(grade.pass).toBe(false);
  expect(grade.score).toBe(0);
  expect(grade.reason).toContain('duplicate key "eggs"');
});

test("each missed expectation lowers the score and names itself", () => {
  const output = breakfast();
  output.items = output.items.slice(0, 1); // only the eggs: 1 item, 156 kcal

  const grade = gradeParse({ outcome: "parsed", output }, expected);

  expect(grade.pass).toBe(false);
  expect(grade.score).toBe(0.5);
  expect(grade.reason).toBe(
    "items: 1 items, expected 2–3; kcal: 156 kcal, expected 300–450",
  );
});

test("a parse that asks when the meal was eaten meets an asked part of the day", () => {
  const output = breakfast();
  output.eatenAt = { ...output.eatenAt, time: null };
  output.questions = [
    {
      key: "when",
      text: "When did you eat this?",
      itemKey: null,
      sets: "partOfDay",
      answers: ["now", "morning", "lunchtime"],
    },
  ];

  const grade = gradeParse(
    { outcome: "parsed", output },
    { ...expected, partOfDay: "asked" },
  );

  expect(grade.pass).toBe(true);
});

test("Add more fails when a key of the previous parse is lost", () => {
  const output = breakfast();
  output.items[0].key = "two-eggs";

  const grade = gradeParse(
    { outcome: "parsed", output },
    { ...expected, keepsKeys: { eggs: "egg", toast: "toast" } },
  );

  expect(grade.pass).toBe(false);
  expect(grade.reason).toBe("keys: previous keys lost or moved: eggs");
});

test("Add more fails when a previous key moves to something else", () => {
  const output = breakfast();
  output.items[2].key = "toast"; // the butter takes the toast's key
  output.items[1].key = "bread";

  const grade = gradeParse(
    { outcome: "parsed", output },
    { ...expected, keepsKeys: { eggs: "egg", toast: "toast" } },
  );

  expect(grade.pass).toBe(false);
  expect(grade.reason).toBe("keys: previous keys lost or moved: toast");
});

test("an amount the words don't give is asked about, never shown on the chip", () => {
  const output = breakfast();
  output.items[0].label = "Eggs";
  output.questions = [
    {
      key: "how-many-eggs",
      text: "How many eggs?",
      itemKey: "eggs",
      sets: "quantity",
      answers: ["1", "2", "3", "4"],
    },
  ];

  const grade = gradeParse(
    { outcome: "parsed", output },
    { ...expected, asksAmountOf: ["egg"] },
  );

  expect(grade.pass).toBe(true);
});

test("an amount the words don't give fails when the chip shows a number, or nothing asks", () => {
  const grade = gradeParse(
    { outcome: "parsed", output: breakfast() },
    { ...expected, asksAmountOf: ["egg"] },
  );

  expect(grade.pass).toBe(false);
  expect(grade.reason).toBe(
    'amounts: "2 eggs" shows an amount the words don\'t give; nothing asks how much egg',
  );
});
