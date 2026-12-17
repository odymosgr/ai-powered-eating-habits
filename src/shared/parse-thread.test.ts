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
    context: [
      { key: "home", kind: "place", label: "At home", status: "stated" },
    ],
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
      {
        key: "company",
        text: "Who were you with?",
        itemKey: null,
        sets: "company",
        answers: ["alone", "family", "friends"],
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
  output.items[0].nutrition = {
    kcal: 77.6,
    proteinG: 6.28,
    carbsG: 0.55,
    fatG: 5.34,
  };

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" && result.output.items[0].nutrition,
  ).toEqual({ kcal: 78, proteinG: 6.3, carbsG: 0.6, fatG: 5.3 });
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
  [
    "a negative calorie count",
    withItem(0, {
      nutrition: { kcal: -5, proteinG: 6.3, carbsG: 0.6, fatG: 5.3 },
    }),
  ],
  [
    "a quantity over 100",
    withItem(0, { amount: { quantity: 500, unit: "egg", portion: null } }),
  ],
  ["an unknown context kind", withContext(0, { kind: "mood" as "other" })],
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
  [
    "a place answer that isn't on the list",
    withQuestion(2, { sets: "place", answers: ["home", "the moon"] }),
  ],
  ["a company question about an item", withQuestion(2, { itemKey: "eggs" })],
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

  // The company question code adds takes the fifth place.
  expect(
    result.outcome === "parsed" && result.output.questions.map((q) => q.key),
  ).toEqual([
    "question-1",
    "question-2",
    "question-3",
    "question-4",
    "with-whom",
  ]);
});

test("asks where and with whom when the words don't say", async () => {
  const output = breakfast();
  output.context = [];
  output.questions = output.questions.filter((q) => q.sets !== "company");

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" &&
      result.output.questions.map((q) => [q.key, q.sets, q.answers]),
  ).toEqual([
    ["bread", null, ["White", "Whole-grain", "Sourdough"]],
    ["egg-count", "quantity", ["1", "2", "3", "4"]],
    ["where", "place", ["home", "work", "restaurant", "onTheGo", "elsewhere"]],
    [
      "with-whom",
      "company",
      ["alone", "family", "friends", "colleagues", "others"],
    ],
  ]);
});

test("a stated place or company needs no question", async () => {
  const output = breakfast();
  output.context.push({
    key: "friends",
    kind: "company",
    label: "With friends",
    status: "stated",
  });
  output.questions = output.questions.filter((q) => q.sets !== "company");

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" && result.output.questions.map((q) => q.key),
  ).toEqual(["bread", "egg-count"]);
});

test("a guessed place is still asked about", async () => {
  const output = withContext(0, { status: "inferred" });

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" && result.output.questions.map((q) => q.sets),
  ).toEqual([null, "quantity", "company", "place"]);
});

test("an added question takes a free key", async () => {
  const output = breakfast();
  output.context = [];
  output.items[2] = { ...output.items[2], key: "where" };

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" &&
      result.output.questions.find((q) => q.sets === "place")?.key,
  ).toBe("where-2");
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
    label: "Just now",
    status: "inferred",
    daysAgo: 0,
    time: "08:12",
    partOfDay: null,
  });
});

test("a guessed time comes with a question about when, last, for if it's dropped", async () => {
  const output = withEatenAt({
    label: "Today",
    status: "inferred",
    time: null,
    partOfDay: null,
  });

  const result = await parseThread(thread, replying(output));

  expect(result.outcome === "parsed" && result.output.questions.at(-1)).toEqual(
    {
      key: "eaten-at-when",
      text: "When did you eat this?",
      itemKey: null,
      sets: "partOfDay",
      answers: [
        "now",
        "morning",
        "lunchtime",
        "afternoon",
        "evening",
        "lateNight",
      ],
    },
  );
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

test("a day without a time asks when without just now", async () => {
  const output = withEatenAt({
    label: "Yesterday",
    status: "stated",
    daysAgo: 1,
    time: null,
    partOfDay: null,
  });

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" && result.output.questions.at(-1)?.answers,
  ).toEqual(["morning", "lunchtime", "afternoon", "evening", "lateNight"]);
});

test("the AI's own question about when is the only one", async () => {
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

  expect(
    result.outcome === "parsed" &&
      result.output.questions.filter((q) => q.sets === "partOfDay"),
  ).toHaveLength(1);
});

test("code's question about when isn't cut by the 5 limit, being asked only after a drop", async () => {
  const output = withEatenAt({
    status: "inferred",
    time: null,
    partOfDay: null,
  });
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
    "with-whom",
    "eaten-at-when",
  ]);
});

test("the AI can't use code's question key", async () => {
  const output = breakfast();
  output.questions[0] = { ...output.questions[0], key: "eaten-at-when" };

  expect(await parseThread(thread, replying(output))).toEqual({
    outcome: "failed",
    error: expect.stringContaining("reserved"),
  });
});

test("a re-parse sends the previous parse without code's question about when", async () => {
  const first = await parseThread(
    thread,
    replying(withEatenAt({ status: "inferred", time: null, partOfDay: null })),
  );
  const previousParse = first.outcome === "parsed" ? first.output : null;
  const llm = jest.fn(replying(breakfast()));

  await parseThread({ ...thread, previousParse }, llm);

  const [[request]] = llm.mock.calls;
  expect(request.prompt).toContain('"Just now"');
  expect(request.prompt).not.toContain("eaten-at-when");
});

test("a re-parse that copies the guessed time keeps the question about when", async () => {
  const output = withEatenAt({
    label: "Just now",
    status: "inferred",
    time: "08:12",
    partOfDay: null,
  });

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" && result.output.questions.at(-1)?.key,
  ).toBe("eaten-at-when");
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

function withContext(
  index: number,
  change: Partial<ParseOutput["context"][number]>,
): ParseOutput {
  const output = breakfast();
  output.context[index] = { ...output.context[index], ...change };
  return output;
}

function withEatenAt(change: Partial<ParseOutput["eatenAt"]>): ParseOutput {
  const output = breakfast();
  output.eatenAt = { ...output.eatenAt, ...change };
  return output;
}
