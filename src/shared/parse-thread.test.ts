import type { ParseOutput } from "./parse-output";
import { type Llm, parseThread, type ThreadToParse } from "./parse-thread";
import type { ReplacedMeal } from "./replaced-meal";

const thread: ThreadToParse = {
  timezone: "Europe/Athens",
  pinnedDay: null,
  replacedMeal: null,
  messages: [
    {
      id: "message-1",
      text: "Two eggs and two slices of toast this morning",
      // 08:12 in Athens.
      sentAt: "2026-12-07T06:12:00Z",
    },
  ],
  previousParse: null,
  choices: [],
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
      { key: "place", kind: "place", label: "At home", status: "stated" },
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
        key: "with-whom",
        text: "Who were you with?",
        itemKey: null,
        sets: "company",
        answers: ["alone", "family", "friends", "colleagues", "others"],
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
  ["the day question's key", withItem(2, { key: "eaten-at-day" })],
  ["the place question's key", withItem(2, { key: "where" })],
  ["the company question's key", withQuestion(0, { key: "with-whom" })],
  ["the place chip's key", withItem(2, { key: "place" })],
  ["the company chip's key", withQuestion(0, { key: "company" })],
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
  ).toEqual([null, "quantity", "place", "company"]);
});

test("the AI's own place and company questions give way to code's, under fixed keys", async () => {
  const output = breakfast();
  output.context = [];
  output.questions.push({
    key: "where-eaten",
    text: "Where were you?",
    itemKey: null,
    sets: "place",
    answers: ["home", "work"],
  });

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" &&
      result.output.questions.map((q) => [q.key, q.text, q.answers.length]),
  ).toEqual([
    ["bread", "What bread was the toast?", 3],
    ["egg-count", "How many eggs?", 4],
    ["where", "Where did you eat?", 5],
    ["with-whom", "Who were you with?", 5],
  ]);
});

test("place and company chips take fixed keys, one of each kind", async () => {
  const output = breakfast();
  output.context = [
    { key: "at-home", kind: "place", label: "At home", status: "inferred" },
    {
      key: "friends",
      kind: "company",
      label: "With friends",
      status: "stated",
    },
    {
      key: "family",
      kind: "company",
      label: "With family",
      status: "inferred",
    },
    { key: "birthday", kind: "other", label: "Birthday", status: "stated" },
  ];

  const result = await parseThread(thread, replying(output));

  expect(
    result.outcome === "parsed" &&
      result.output.context.map((c) => [c.key, c.label]),
  ).toEqual([
    ["place", "At home"],
    ["company", "With friends"],
    ["birthday", "Birthday"],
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

test("a re-parse sends the user's latest choice per key", async () => {
  const llm = jest.fn(replying(breakfast()));

  await parseThread(
    {
      ...thread,
      previousParse: breakfast(),
      choices: [
        { kind: "drop", targetKey: "butter", value: null },
        { kind: "restore", targetKey: "butter", value: null },
        { kind: "drop", targetKey: "butter", value: null },
        { kind: "lock", targetKey: "place", value: null },
        { kind: "answer", targetKey: "egg-count", value: "3" },
        { kind: "skip", targetKey: "bread", value: null },
      ],
    },
    llm,
  );

  const [[request]] = llm.mock.calls;
  expect(request.prompt).toContain(
    JSON.stringify([
      { key: "butter", choice: "dropped" },
      { key: "place", choice: "kept" },
      { key: "egg-count", choice: "answered", answer: "3" },
      { key: "bread", choice: "skipped" },
    ]),
  );
});

describe("a re-parse that stops asking an answered question", () => {
  const answered = (targetKey: string, value: string) => ({
    ...thread,
    previousParse: breakfast(),
    choices: [{ kind: "answer" as const, targetKey, value }],
  });
  const withoutQuestion = (key: string, output = breakfast()) => ({
    ...output,
    questions: output.questions.filter((q) => q.key !== key),
  });
  const questionKeys = (result: Awaited<ReturnType<typeof parseThread>>) =>
    result.outcome === "parsed" && result.output.questions.map((q) => q.key);

  test("keeps it, so the answer still counts, while what it sets is unchanged", async () => {
    const result = await parseThread(
      answered("egg-count", "3"),
      replying(withoutQuestion("egg-count")),
    );

    expect(
      result.outcome === "parsed" &&
        result.output.questions.find((q) => q.key === "egg-count"),
    ).toEqual(breakfast().questions[1]);
  });

  test("drops it when the new words change what it sets", async () => {
    const output = withoutQuestion(
      "egg-count",
      withItem(0, {
        label: "4 eggs",
        amount: { quantity: 4, unit: "egg", portion: null },
      }),
    );

    const result = await parseThread(
      answered("egg-count", "3"),
      replying(output),
    );

    expect(questionKeys(result)).toEqual(["bread", "with-whom"]);
  });

  test("keeps an answer about an item while the item is there", async () => {
    const result = await parseThread(
      answered("bread", "Sourdough"),
      replying(withoutQuestion("bread")),
    );

    expect(questionKeys(result)).toContain("bread");
  });

  test("drops an answer about an item the new words took out", async () => {
    const output = withoutQuestion("bread");
    output.items = output.items.filter((item) => item.key === "eggs");
    output.questions = output.questions.filter((q) => q.itemKey !== "toast");

    const result = await parseThread(
      answered("bread", "Sourdough"),
      replying(output),
    );

    expect(questionKeys(result)).not.toContain("bread");
  });

  test("drops it when the AI kept it but the new words changed what it sets", async () => {
    const output = withItem(0, {
      label: "4 eggs",
      amount: { quantity: 4, unit: "egg", portion: null },
    });

    const result = await parseThread(
      answered("egg-count", "3"),
      replying(output),
    );

    expect(questionKeys(result)).not.toContain("egg-count");
  });

  test("an answered where is still asked under its key, though the AI asked its own way", async () => {
    const output = breakfast();
    output.context = [];
    output.questions.push({
      key: "location",
      text: "Where was this?",
      itemKey: null,
      sets: "place",
      answers: ["home", "work"],
    });

    const result = await parseThread(
      answered("where", "work"),
      replying(output),
    );

    expect(questionKeys(result)).toContain("where");
    expect(questionKeys(result)).not.toContain("location");
  });

  test("a skip isn't kept", async () => {
    const result = await parseThread(
      {
        ...thread,
        previousParse: breakfast(),
        choices: [{ kind: "skip", targetKey: "bread", value: null }],
      },
      replying(withoutQuestion("bread")),
    );

    expect(questionKeys(result)).not.toContain("bread");
  });
});

test("answered and skipped questions don't count toward the 5", async () => {
  const output = breakfast();
  output.questions = Array.from({ length: 7 }, (_, i) => ({
    key: `question-${i + 1}`,
    text: `Question ${i + 1}?`,
    itemKey: null,
    sets: null,
    answers: ["Yes", "No"],
  }));

  const result = await parseThread(
    {
      ...thread,
      previousParse: breakfast(),
      choices: [
        { kind: "answer", targetKey: "question-1", value: "Yes" },
        { kind: "skip", targetKey: "question-2", value: null },
        { kind: "answer", targetKey: "with-whom", value: "alone" },
      ],
    },
    replying(output),
  );

  // with-whom is answered, so 5 still to ask besides it.
  expect(
    result.outcome === "parsed" && result.output.questions.map((q) => q.key),
  ).toEqual([
    "question-1",
    "question-2",
    "question-3",
    "question-4",
    "question-5",
    "question-6",
    "question-7",
    "with-whom",
  ]);
});

test("a re-parse sends only the choices about what the previous parse holds", async () => {
  const llm = jest.fn(replying(breakfast()));

  await parseThread(
    {
      ...thread,
      previousParse: breakfast(),
      choices: [
        { kind: "drop", targetKey: "butter", value: null },
        { kind: "answer", targetKey: "made-up", value: "x".repeat(80) },
      ],
    },
    llm,
  );

  const [[request]] = llm.mock.calls;
  expect(request.prompt).toContain('[{"key":"butter","choice":"dropped"}]');
});

// The words were sent on Monday 7 December.
describe("a log pinned to a day", () => {
  const thursday = { ...thread, pinnedDay: "2026-12-03" };
  const eatenAt = async (pinned: ThreadToParse, output: ParseOutput) => {
    const result = await parseThread(pinned, replying(output));
    return result.outcome === "parsed" && result.output.eatenAt;
  };

  test("gives the AI the day as a fact", async () => {
    const llm = jest.fn(replying(breakfast()));
    await parseThread(thursday, llm);
    await parseThread(thread, llm);

    const [[pinned], [unpinned]] = llm.mock.calls;
    const fact = "The user logs this meal for Thursday, December 3.";
    expect(pinned.prompt).toContain(fact);
    expect(unpinned.prompt).not.toContain("The user logs this meal for");
  });

  test("is on that day whatever day the words name, at the words' time", async () => {
    const output = withEatenAt({
      label: "Yesterday evening",
      daysAgo: 1,
      partOfDay: "evening",
    });

    expect(await eatenAt(thursday, output)).toEqual({
      label: "Thu · Evening",
      status: "stated",
      daysAgo: 4,
      time: null,
      partOfDay: "evening",
    });
  });

  test("shows a clock time beside the day", async () => {
    const output = withEatenAt({ time: "20:15", partOfDay: null });

    expect(await eatenAt(thursday, output)).toMatchObject({
      label: "Thu · 20:15",
      time: "20:15",
    });
  });

  test("with no time in the words, guesses the log's clock time on that day", async () => {
    const output = withEatenAt({ time: null, partOfDay: null });

    expect(await eatenAt(thursday, output)).toMatchObject({
      label: "Thu · 08:12",
      status: "inferred",
      time: "08:12",
    });
    expect(
      await eatenAt({ ...thread, pinnedDay: "2026-12-07" }, output),
    ).toMatchObject({ label: "Just now", daysAgo: 0 });
  });

  test("counts its days from the day the words were sent, on the user's clock", async () => {
    // Already Monday in Athens, still Sunday in UTC.
    const justAfterMidnight = {
      ...thursday,
      messages: [{ ...thread.messages[0], sentAt: "2026-12-06T22:30:00Z" }],
    };

    expect(await eatenAt(justAfterMidnight, breakfast())).toMatchObject({
      daysAgo: 4,
    });
  });

  test("a past day is never now", async () => {
    const asking = (answers: string[]) => ({
      ...withEatenAt({ time: null, partOfDay: null }),
      questions: [
        {
          key: "when",
          text: "When did you eat this?",
          itemKey: null,
          sets: "partOfDay" as const,
          answers,
        },
      ],
    });
    const answersFor = async (pinnedDay: string, answers: string[]) => {
      const result = await parseThread(
        { ...thread, pinnedDay },
        replying(asking(answers)),
      );
      return result.outcome === "parsed" && result.output.questions[0].answers;
    };

    expect(await answersFor("2026-12-03", ["now", "morning"])).toEqual([
      "morning",
    ]);
    expect(await answersFor("2026-12-03", ["now"])).toEqual([
      "morning",
      "lunchtime",
      "afternoon",
      "evening",
      "lateNight",
    ]);
    expect(await answersFor("2026-12-07", ["now", "morning"])).toEqual([
      "now",
      "morning",
    ]);
  });

  test("an answer about when still counts after a re-parse", async () => {
    const whenQuestion = {
      key: "when",
      text: "When did you eat this?",
      itemKey: null,
      sets: "partOfDay" as const,
      answers: ["morning", "evening"],
    };
    const asked = withEatenAt({ time: null, partOfDay: null });
    asked.questions = [whenQuestion];
    const first = await parseThread(thursday, replying(asked));
    const again = withEatenAt({ time: null, partOfDay: null });
    again.questions = [];

    const result = await parseThread(
      {
        ...thursday,
        previousParse: first.outcome === "parsed" ? first.output : null,
        choices: [{ kind: "answer", targetKey: "when", value: "evening" }],
      },
      replying(again),
    );

    expect(
      result.outcome === "parsed" && result.output.questions,
    ).toContainEqual(whenQuestion);
  });
});

// The words were sent at 08:12 on Monday 7 December.
describe("a log that replaces a meal", () => {
  const replacing = (kept: Partial<ReplacedMeal> = {}): ThreadToParse => ({
    ...thread,
    pinnedDay: "2026-12-03",
    replacedMeal: {
      time: "13:05",
      partOfDay: null,
      place: "At work",
      company: "With colleagues",
      ...kept,
    },
  });
  const silent = (): ParseOutput => ({
    ...withEatenAt({ time: null, partOfDay: null, status: "inferred" }),
    context: [],
  });
  const outputOf = async (read: ThreadToParse, output: ParseOutput) => {
    const result = await parseThread(read, replying(output));
    if (result.outcome === "failed") throw new Error(result.error);
    return result.output;
  };
  const chips = (output: ParseOutput) =>
    output.context.map(({ key, label, status }) => [key, label, status]);
  const keysOf = (output: ParseOutput) => output.questions.map((q) => q.key);

  test("gives the AI the old meal's time, place and company as facts", async () => {
    const llm = jest.fn(replying(breakfast()));
    await parseThread(replacing(), llm);
    await parseThread(replacing({ partOfDay: "evening", place: null }), llm);
    await parseThread(thread, llm);

    const [[exact], [partial], [other]] = llm.mock.calls;
    expect(exact.prompt).toContain(
      "Time: 13:05\nPlace: At work\nCompany: With colleagues",
    );
    expect(partial.prompt).toContain("Time: Evening\nCompany:");
    expect(other.prompt).not.toContain("It replaces a meal");
  });

  test("keeps the old place and company as stated, and asks neither", async () => {
    const output = await outputOf(replacing(), silent());

    expect(chips(output)).toEqual([
      ["place", "At work", "stated"],
      ["company", "With colleagues", "stated"],
    ]);
    expect(keysOf(output)).toEqual(["bread", "egg-count"]);
  });

  test("the new words' own place wins, a guess about it doesn't", async () => {
    const at = (status: "stated" | "inferred") => ({
      ...silent(),
      context: [
        { key: "place", kind: "place" as const, label: "At home", status },
      ],
    });

    expect(chips(await outputOf(replacing(), at("stated")))).toEqual([
      ["place", "At home", "stated"],
      ["company", "With colleagues", "stated"],
    ]);
    expect(chips(await outputOf(replacing(), at("inferred")))).toEqual([
      ["place", "At work", "stated"],
      ["company", "With colleagues", "stated"],
    ]);
  });

  test("asks what the old meal didn't say", async () => {
    const output = await outputOf(
      replacing({ place: null, company: null }),
      silent(),
    );

    expect(keysOf(output)).toEqual([
      "bread",
      "egg-count",
      "where",
      "with-whom",
    ]);
  });

  test("keeps the old clock time, on its day, when the words give none", async () => {
    const output = await outputOf(replacing(), silent());

    expect(output.eatenAt).toEqual({
      label: "Thu · 13:05",
      status: "stated",
      daysAgo: 4,
      time: "13:05",
      partOfDay: null,
    });
    expect(keysOf(output)).not.toContain("eaten-at-when");
  });

  test("keeps an old part of the day as one", async () => {
    const output = await outputOf(
      replacing({ time: "23:30", partOfDay: "lateNight" }),
      silent(),
    );

    expect(output.eatenAt).toMatchObject({
      label: "Thu · Late night",
      daysAgo: 4,
      time: null,
      partOfDay: "lateNight",
    });
  });

  test("a time the words give wins, on the old meal's day", async () => {
    expect(
      (
        await outputOf(
          replacing(),
          withEatenAt({ daysAgo: 0, time: null, partOfDay: "evening" }),
        )
      ).eatenAt,
    ).toMatchObject({ label: "Thu · Evening", daysAgo: 4, time: null });
    expect(
      (
        await outputOf(
          replacing({ partOfDay: "evening" }),
          withEatenAt({ time: "20:15", partOfDay: null }),
        )
      ).eatenAt,
    ).toMatchObject({ label: "Thu · 20:15", time: "20:15", partOfDay: null });
  });

  test("a question about when keeps the old time for if it's skipped", async () => {
    const when = {
      key: "when",
      text: "When was it, then?",
      itemKey: null,
      sets: "partOfDay" as const,
      answers: ["morning", "evening"],
    };
    const output = await outputOf(replacing(), {
      ...silent(),
      questions: [when],
    });

    expect(output.questions).toEqual([when]);
    expect(output.eatenAt).toMatchObject({ time: "13:05" });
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

// The words were sent at 08:12 on Monday 7 December.
describe("words that point more than a week back", () => {
  const dayQuestion = {
    key: "eaten-at-day",
    text: "A meal can't be logged more than a week ago. When did you eat it?",
    itemKey: null,
    sets: "day",
    answers: ["0", "1", "2", "3", "4", "5", "6"],
  };
  const outputOf = async (output: ParseOutput, read = thread) => {
    const result = await parseThread(read, replying(output));
    if (result.outcome === "failed") throw new Error(result.error);
    return result.output;
  };
  const keysOf = (output: ParseOutput) => output.questions.map((q) => q.key);

  test.each([7, 10, 365])(
    "%i days ago: drops the time and asks the day first",
    async (daysAgo) => {
      const output = await outputOf(
        withEatenAt({ label: "Long ago, 20:00", daysAgo, time: "20:00" }),
      );

      expect(output.questions[0]).toEqual(dayQuestion);
      // The day stays one Done refuses until the question is answered; the
      // log's clock time is a guess, as for any words without a time.
      expect(output.eatenAt).toEqual({
        label: "At 08:12",
        status: "inferred",
        daysAgo,
        time: "08:12",
        partOfDay: null,
      });
      expect(output.questions.at(-1)).toMatchObject({
        key: "eaten-at-when",
        answers: ["morning", "lunchtime", "afternoon", "evening", "lateNight"],
      });
    },
  );

  test.each([0, 6])("%i days ago is untouched", async (daysAgo) => {
    const words = withEatenAt({ daysAgo });
    const output = await outputOf(words);

    expect(output.eatenAt).toEqual(words.eatenAt);
    expect(keysOf(output)).not.toContain("eaten-at-day");
  });

  test("a pinned thread is untouched", async () => {
    const output = await outputOf(withEatenAt({ daysAgo: 10 }), {
      ...thread,
      pinnedDay: "2026-12-03",
    });

    expect(output.eatenAt).toMatchObject({
      daysAgo: 4,
      partOfDay: "morning",
      label: "Thu · Morning",
    });
    expect(keysOf(output)).not.toContain("eaten-at-day");
  });

  test("the AI's own questions about when give way to code's", async () => {
    const tooOld = withEatenAt({ daysAgo: 10 });
    const when = {
      key: "when",
      text: "When?",
      itemKey: null,
      sets: "partOfDay" as const,
      answers: ["now", "evening"],
    };
    const which = {
      key: "which-day",
      text: "Which day?",
      itemKey: null,
      sets: "day" as const,
      answers: ["Monday"],
    };
    const output = await outputOf({
      ...tooOld,
      questions: [when, which, ...tooOld.questions],
    });

    expect(keysOf(output)).toEqual([
      "eaten-at-day",
      "bread",
      "egg-count",
      "with-whom",
      "eaten-at-when",
    ]);
  });

  test("the day question counts toward the 5, and isn't cut", async () => {
    const output = await outputOf({
      ...withEatenAt({ daysAgo: 10 }),
      context: [],
      questions: Array.from({ length: 5 }, (_, i) => ({
        key: `question-${i + 1}`,
        text: "What kind?",
        itemKey: null,
        sets: null,
        answers: ["This", "That"],
      })),
    });

    expect(keysOf(output)).toEqual([
      "eaten-at-day",
      "question-1",
      "question-2",
      "where",
      "with-whom",
      "eaten-at-when",
    ]);
  });

  describe("on a re-parse, once answered", () => {
    const answeredThread = async (): Promise<ThreadToParse> => ({
      ...thread,
      previousParse: await outputOf(withEatenAt({ daysAgo: 10 })),
      choices: [{ kind: "answer", targetKey: "eaten-at-day", value: "2" }],
    });

    test("is still there, so its answer counts, even if the words' day reads differently", async () => {
      const again = await outputOf(
        withEatenAt({ daysAgo: 11 }),
        await answeredThread(),
      );

      expect(again.questions[0]).toEqual(dayQuestion);
    });

    test("keeps the time the added words give, though they still point too far back", async () => {
      const again = await outputOf(
        withEatenAt({
          label: "10 days ago, 20:00",
          daysAgo: 10,
          time: "20:00",
          partOfDay: null,
        }),
        await answeredThread(),
      );

      // The answer says the day, so the chip names only the time.
      expect(again.eatenAt).toEqual({
        label: "At 20:00",
        status: "stated",
        daysAgo: 10,
        time: "20:00",
        partOfDay: null,
      });
      expect(again.questions[0]).toEqual(dayQuestion);
      expect(keysOf(again)).not.toContain("eaten-at-when");
    });

    test("keeps the part of the day the words give", async () => {
      const again = await outputOf(
        withEatenAt({
          label: "10 days ago, evening",
          daysAgo: 10,
          partOfDay: "evening",
        }),
        await answeredThread(),
      );

      expect(again.eatenAt).toMatchObject({
        label: "Evening",
        status: "stated",
        partOfDay: "evening",
      });
    });

    test("without a time in the words, still guesses the log's clock time", async () => {
      const again = await outputOf(
        withEatenAt({ label: "10 days ago", daysAgo: 10, partOfDay: null }),
        await answeredThread(),
      );

      expect(again.eatenAt).toMatchObject({
        label: "At 08:12",
        status: "inferred",
        time: "08:12",
      });
      expect(keysOf(again).at(-1)).toBe("eaten-at-when");
    });

    test("is gone when the new words give a day in the week", async () => {
      const again = await outputOf(
        withEatenAt({ daysAgo: 1 }),
        await answeredThread(),
      );

      expect(keysOf(again)).not.toContain("eaten-at-day");
      expect(again.eatenAt).toMatchObject({ daysAgo: 1, partOfDay: "morning" });
    });

    test("isn't sent to the AI as a question of its own", async () => {
      const llm = jest.fn(replying(breakfast()));
      await parseThread(await answeredThread(), llm);

      expect(llm.mock.calls[0][0].prompt).not.toContain(dayQuestion.text);
    });
  });
});
