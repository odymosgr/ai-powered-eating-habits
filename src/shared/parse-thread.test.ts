import type { ParseOutput } from "./parse-output";
import { type Llm, parseThread, type ThreadToParse } from "./parse-thread";

const thread: ThreadToParse = {
  timezone: "Europe/Athens",
  messages: [
    {
      id: "message-1",
      text: "Two eggs and two slices of toast this morning",
      // 08:12 in Athens.
      sentAt: "2026-12-07T06:12:00Z",
    },
  ],
  previousParse: null,
};

function breakfast(): ParseOutput {
  return {
    mealName: "Breakfast",
    occasion: "meal",
    eatenAt: {
      label: "This morning",
      status: "stated",
      daysAgo: 0,
      time: null,
      partOfDay: "morning",
    },
    items: [
      {
        key: "eggs",
        parentKey: null,
        name: "Egg",
        label: "2 eggs",
        status: "stated",
        quantity: 2,
        unit: "egg",
        portion: null,
        kcal: 78,
        proteinG: 6.3,
        fatG: 5.3,
        carbsG: 0.6,
      },
      {
        key: "toast",
        parentKey: null,
        name: "Toast",
        label: "2 slices of toast",
        status: "stated",
        quantity: 2,
        unit: "slice",
        portion: null,
        kcal: 80,
        proteinG: 3,
        fatG: 1,
        carbsG: 15,
      },
      {
        key: "butter",
        parentKey: "toast",
        name: "Butter",
        label: "Butter",
        status: "inferred",
        quantity: 1,
        unit: "pat",
        portion: "normal",
        kcal: 36,
        proteinG: 0,
        fatG: 4.1,
        carbsG: 0,
      },
    ],
    context: [{ key: "home", label: "At home", status: "inferred" }],
    questions: [
      {
        key: "bread",
        text: "What bread was the toast?",
        itemKey: "toast",
        sets: null,
        answers: ["White", "Whole-grain", "Sourdough"],
      },
      {
        key: "egg-count",
        text: "How many eggs?",
        itemKey: "eggs",
        sets: "quantity",
        answers: ["1", "2", "3", "4"],
      },
    ],
  };
}

const replying =
  (reply: unknown): Llm =>
  async () =>
    reply;

test("saves the LLM's parse of the thread", async () => {
  const llm = jest.fn(replying(breakfast()));

  const result = await parseThread(thread, llm);

  expect(result).toEqual({ outcome: "parsed", output: breakfast() });
  const [request] = llm.mock.calls[0];
  expect(request.prompt).toContain(
    "Two eggs and two slices of toast this morning",
  );
});

test("rounds kcal to whole numbers and grams to one decimal", async () => {
  const output = breakfast();
  output.items[0] = {
    ...output.items[0],
    kcal: 77.6,
    proteinG: 6.28,
    fatG: 5.34,
    carbsG: 0.55,
  };

  const result = await parseThread(thread, replying(output));

  expect(result.outcome === "parsed" && result.output.items[0]).toMatchObject({
    kcal: 78,
    proteinG: 6.3,
    fatG: 5.3,
    carbsG: 0.6,
  });
});

test("an LLM call that throws becomes a failed parse", async () => {
  const llm: Llm = async () => {
    throw new Error("overloaded");
  };

  expect(await parseThread(thread, llm)).toEqual({
    outcome: "failed",
    error: expect.stringContaining("overloaded"),
  });
});

test.each([
  ["not an object", "Breakfast"],
  ["a missing field", { ...breakfast(), occasion: undefined }],
  ["an unknown occasion", { ...breakfast(), occasion: "brunch" }],
  ["a negative calorie count", withItem(0, { kcal: -5 })],
  ["a quantity over 100", withItem(0, { quantity: 500 })],
  ["a clock time that isn't one", withEatenAt({ time: "25:99" })],
])("off-schema output (%s) becomes a failed parse", async (_, reply) => {
  expect(await parseThread(thread, replying(reply))).toEqual({
    outcome: "failed",
    error: expect.any(String),
  });
});

test.each([
  ["a duplicate key", withItem(1, { key: "eggs" })],
  ["a key shared by an item and a question", withQuestion(0, { key: "toast" })],
  ["the reserved time key", withItem(0, { key: "eaten-at" })],
  ["a missing parent", withItem(2, { parentKey: "jam" })],
  [
    "an extra's extra",
    (() => {
      const output = breakfast();
      output.items.push({
        ...output.items[2],
        key: "salt",
        parentKey: "butter",
      });
      return output;
    })(),
  ],
  ["a question about a missing item", withQuestion(0, { itemKey: "jam" })],
  ["a quantity question with no item", withQuestion(1, { itemKey: null })],
  [
    "a part-of-day question about an item",
    withQuestion(1, { sets: "partOfDay", answers: ["now", "morning"] }),
  ],
  [
    "a quantity answer that isn't a positive number",
    withQuestion(1, { answers: ["1", "a few"] }),
  ],
  [
    "a portion answer that isn't a portion",
    withQuestion(1, { sets: "portion", answers: ["small", "huge"] }),
  ],
])("broken references (%s) become a failed parse", async (_, reply) => {
  expect(await parseThread(thread, replying(reply))).toEqual({
    outcome: "failed",
    error: expect.any(String),
  });
});

test("more than 5 questions are cut to 5", async () => {
  const output = breakfast();
  output.questions = Array.from({ length: 7 }, (_, i) => ({
    key: `question-${i + 1}`,
    text: `Question ${i + 1}?`,
    itemKey: null,
    sets: null,
    answers: ["Yes", "No"],
  }));

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" && result.output.questions.map((q) => q.key),
  ).toEqual([
    "question-1",
    "question-2",
    "question-3",
    "question-4",
    "question-5",
  ]);
});

test("with no time in the words, the meal was eaten at the log time", async () => {
  const output = withEatenAt({
    label: "Today",
    status: "inferred",
    time: null,
    partOfDay: null,
  });

  const result = await parseThread(thread, replying(output));

  expect(result.outcome === "parsed" && result.output.eatenAt).toEqual({
    label: "Today, 08:12",
    status: "inferred",
    daysAgo: 0,
    time: "08:12",
    partOfDay: null,
  });
});

test("a day without a time keeps the log's clock time, as a guess", async () => {
  const output = withEatenAt({
    label: "Yesterday",
    status: "stated",
    daysAgo: 1,
    time: null,
    partOfDay: null,
  });

  const result = await parseThread(thread, replying(output));

  expect(result.outcome === "parsed" && result.output.eatenAt).toMatchObject({
    label: "Yesterday, 08:12",
    status: "inferred",
    daysAgo: 1,
    time: "08:12",
  });
});

test("a question about when leaves the time to its answer", async () => {
  const output = withEatenAt({ time: null, partOfDay: null });
  output.questions = [
    {
      key: "when",
      text: "When did you eat this?",
      itemKey: null,
      sets: "partOfDay",
      answers: ["now", "morning", "lunchtime"],
    },
  ];

  const result = await parseThread(thread, replying(output));

  expect(result.outcome === "parsed" && result.output.eatenAt).toMatchObject({
    time: null,
    partOfDay: null,
  });
});

function withItem(
  index: number,
  change: Partial<ParseOutput["items"][number]>,
): ParseOutput {
  const output = breakfast();
  output.items[index] = { ...output.items[index], ...change };
  return output;
}

function withQuestion(
  index: number,
  change: Partial<ParseOutput["questions"][number]>,
): ParseOutput {
  const output = breakfast();
  output.questions[index] = { ...output.questions[index], ...change };
  return output;
}

function withEatenAt(change: Partial<ParseOutput["eatenAt"]>): ParseOutput {
  const output = breakfast();
  output.eatenAt = { ...output.eatenAt, ...change };
  return output;
}
