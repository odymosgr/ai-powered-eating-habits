import { z } from "zod";

import { PART_OF_DAY_LABELS } from "./part-of-day.ts";
import type { ReplacedMeal } from "./replaced-meal.ts";

// The shape the LLM must answer in (spec #10, Parse output shape). Every field
// is required, some nullable: Anthropic's structured output handles nullable
// fields, not optional ones. Bounds and references are checked in code, by
// checkParseOutput, so the schema sent to the LLM stays one it accepts.

export const PORTIONS = ["small", "normal", "large", "xl"] as const;
export const PARTS_OF_DAY = [
  "morning",
  "lunchtime",
  "afternoon",
  "evening",
  "lateNight",
] as const;
// Where and with whom: every parse asks both unless the words state them.
export const PLACES = [
  "home",
  "work",
  "restaurant",
  "onTheGo",
  "elsewhere",
] as const;
export const COMPANY = [
  "alone",
  "family",
  "friends",
  "colleagues",
  "others",
] as const;
export const EATEN_AT_KEY = "eaten-at";
// Code's own question about when, asked only if the guessed time is dropped.
export const EATEN_AT_QUESTION_KEY = "eaten-at-when";
// Code's question about the day, asked when the words point more than a week
// back. Its answers are days-ago, counted like eatenAt's from the day the log
// was started, so an answer means the same day whenever it's picked.
export const EATEN_AT_DAY_QUESTION_KEY = "eaten-at-day";
// A meal can be logged for today and this many days before (plan §3.3).
const MAX_DAYS_AGO = 6;
// Code owns where and with whom: their chips and questions keep these keys
// across re-parses, so a choice about one always finds it (#19).
const CONTEXT_KEYS = {
  place: { chip: "place", question: "where" },
  company: { chip: "company", question: "with-whom" },
} as const;
const RESERVED_KEYS: string[] = [
  EATEN_AT_KEY,
  EATEN_AT_QUESTION_KEY,
  EATEN_AT_DAY_QUESTION_KEY,
  ...Object.values(CONTEXT_KEYS).flatMap(({ chip, question }) => [
    chip,
    question,
  ]),
];
// Per response: each parse asks at most this many.
export const MAX_QUESTIONS = 5;

const status = z.enum(["stated", "inferred"]);

export const parseOutputSchema = z.object({
  mealName: z.string(),
  occasion: z.enum(["meal", "snack"]),
  eatenAt: z.object({
    label: z.string(),
    status,
    daysAgo: z.number(),
    time: z.string().nullable(),
    partOfDay: z.enum(PARTS_OF_DAY).nullable(),
  }),
  items: z.array(
    z.object({
      key: z.string(),
      parentKey: z.string().nullable(),
      name: z.string(),
      label: z.string(),
      status,
      // How much: 2 "egg", or 1 "serving" at a portion for food without pieces.
      amount: z.object({
        quantity: z.number(),
        unit: z.string(),
        portion: z.enum(PORTIONS).nullable(),
      }),
      // For ONE unit at a NORMAL portion, whatever the amount.
      nutrition: z.object({
        kcal: z.number(),
        proteinG: z.number(),
        carbsG: z.number(),
        fatG: z.number(),
      }),
    }),
  ),
  context: z.array(
    z.object({
      key: z.string(),
      kind: z.enum(["place", "company", "other"]),
      label: z.string(),
      status,
    }),
  ),
  questions: z.array(
    z.object({
      key: z.string(),
      text: z.string(),
      itemKey: z.string().nullable(),
      sets: z
        .enum(["quantity", "portion", "partOfDay", "place", "company", "day"])
        .nullable(),
      answers: z.array(z.string()),
    }),
  ),
});

export type ParseOutput = z.infer<typeof parseOutputSchema>;

// LLM output is hostile input (CODING_STANDARDS.md): sizes and counts are capped.
const name = z.string().trim().min(1).max(80);
const key = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(40);
const grams = z.number().min(0).max(500);

const boundedSchema = parseOutputSchema.extend({
  mealName: name,
  eatenAt: parseOutputSchema.shape.eatenAt.extend({
    label: name,
    // Ten years: past a week, code asks for the day instead.
    daysAgo: z.number().int().min(0).max(3650),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable(),
  }),
  items: z
    .array(
      parseOutputSchema.shape.items.element.extend({
        key,
        parentKey: key.nullable(),
        name,
        label: name,
        amount: parseOutputSchema.shape.items.element.shape.amount.extend({
          quantity: z.number().gt(0).max(100),
          unit: name,
        }),
        nutrition: z.object({
          kcal: z.number().min(0).max(5000),
          proteinG: grams,
          carbsG: grams,
          fatG: grams,
        }),
      }),
    )
    .min(1)
    .max(30),
  context: z
    .array(parseOutputSchema.shape.context.element.extend({ key, label: name }))
    .max(10),
  questions: z
    .array(
      parseOutputSchema.shape.questions.element.extend({
        key,
        itemKey: key.nullable(),
        text: z.string().trim().min(1).max(200),
        answers: z.array(name).min(1).max(8),
      }),
    )
    .max(20),
});

export type CheckedParse =
  { ok: true; output: ParseOutput } | { ok: false; error: string };

// Checks what the schema can't (spec #10), then rounds the numbers and cuts the
// questions still to ask to 5: replied holds the keys of questions answered or
// skipped on earlier parses. A pinned thread's day is never asked, nor what a
// replacement keeps of the meal it replaces.
export function checkParseOutput(
  raw: unknown,
  {
    replied = new Set(),
    isPinned = false,
    replaced = null,
  }: {
    replied?: ReadonlySet<string>;
    isPinned?: boolean;
    replaced?: ReplacedMeal | null;
  } = {},
): CheckedParse {
  const parsed = boundedSchema.safeParse(raw);
  if (!parsed.success)
    return { ok: false, error: z.prettifyError(parsed.error) };
  const error = referenceError(parsed.data);
  if (error) return { ok: false, error };

  const read = replaced ? withKept(parsed.data, replaced) : parsed.data;
  const asksDay = !isPinned && read.eatenAt.daysAgo > MAX_DAYS_AGO;
  const output = asksDay
    ? withoutDay(read, replied.has(EATEN_AT_DAY_QUESTION_KEY))
    : read;

  return {
    ok: true,
    output: {
      ...output,
      context: withFixedContextKeys(output.context),
      items: output.items.map((item) => ({
        ...item,
        nutrition: {
          kcal: Math.round(item.nutrition.kcal),
          proteinG: roundToTenth(item.nutrition.proteinG),
          carbsG: roundToTenth(item.nutrition.carbsG),
          fatG: roundToTenth(item.nutrition.fatG),
        },
      })),
      questions: withCodeQuestions(output, replied, asksDay),
    },
  };
}

const CONTEXT_KINDS = ["place", "company"] as const;

// Questions only code asks, afresh on every parse, under fixed keys.
export function isCodeOwned(question: { sets: string | null }): boolean {
  return (
    question.sets === "day" ||
    (CONTEXT_KINDS as readonly (string | null)[]).includes(question.sets)
  );
}
const CONTEXT_QUESTIONS = {
  place: { text: "Where did you eat?", answers: [...PLACES] },
  company: { text: "Who were you with?", answers: [...COMPANY] },
} as const;

// One chip of each kind under its fixed key: the stated one, else the first.
function withFixedContextKeys(
  context: ParseOutput["context"],
): ParseOutput["context"] {
  const kept = CONTEXT_KINDS.flatMap((kind) => {
    const chips = context.filter((chip) => chip.kind === kind);
    const chip = chips.find((c) => c.status === "stated") ?? chips[0];
    return chip ? [{ ...chip, key: CONTEXT_KEYS[kind].chip }] : [];
  });
  return [...kept, ...context.filter((chip) => chip.kind === "other")];
}

// What the new words don't state stays as it was on the replaced meal, stated
// too: the user already said or accepted it. A guess about it gives way.
function withKept(output: ParseOutput, replaced: ReplacedMeal): ParseOutput {
  const { eatenAt } = output;
  const saysTime =
    eatenAt.status === "stated" &&
    (eatenAt.time !== null || eatenAt.partOfDay !== null);
  const kept = CONTEXT_KINDS.flatMap((kind) => {
    const label = replaced[kind];
    const isStated = output.context.some(
      (chip) => chip.kind === kind && chip.status === "stated",
    );
    return label === null || isStated
      ? []
      : [
          {
            key: CONTEXT_KEYS[kind].chip,
            kind,
            label,
            status: "stated" as const,
          },
        ];
  });
  return {
    ...output,
    eatenAt: saysTime
      ? eatenAt
      : {
          ...eatenAt,
          status: "stated",
          time: replaced.partOfDay ? null : replaced.time,
          partOfDay: replaced.partOfDay,
        },
    context: [...output.context, ...kept],
  };
}

// The day the words give can't take a meal. Until the question about it is
// answered, their time says nothing either; then it's the time on the answer's
// day, and the label names only that. daysAgo stays: Done refuses the meal
// without an answer, instead of logging it on a day the user never gave.
function withoutDay(output: ParseOutput, isAnswered: boolean): ParseOutput {
  const { eatenAt } = output;
  const when = eatenAt.time
    ? `At ${eatenAt.time}`
    : eatenAt.partOfDay && PART_OF_DAY_LABELS[eatenAt.partOfDay];
  return {
    ...output,
    eatenAt:
      isAnswered && when
        ? { ...eatenAt, label: when }
        : { ...eatenAt, status: "inferred", time: null, partOfDay: null },
    questions: output.questions.filter((q) => q.sets !== "partOfDay"),
  };
}

const DAY_QUESTION: ParseOutput["questions"][number] = {
  key: EATEN_AT_DAY_QUESTION_KEY,
  text: "A meal can't be logged more than a week ago. When did you eat it?",
  itemKey: null,
  sets: "day",
  answers: Array.from({ length: MAX_DAYS_AGO + 1 }, (_, days) => String(days)),
};

// Code asks the day when the words' own can't take a meal, and where and with
// whom unless the words state them; the AI's own questions about them give way.
// They survive the cut to 5: the other questions give way first.
function withCodeQuestions(
  output: ParseOutput,
  replied: ReadonlySet<string>,
  asksDay: boolean,
): ParseOutput["questions"] {
  const day = asksDay ? [DAY_QUESTION] : [];
  const context = CONTEXT_KINDS.flatMap((kind) => {
    const stated = output.context.some(
      (chip) => chip.kind === kind && chip.status === "stated",
    );
    if (stated) return [];
    return [
      {
        key: CONTEXT_KEYS[kind].question,
        ...CONTEXT_QUESTIONS[kind],
        answers: [...CONTEXT_QUESTIONS[kind].answers],
        itemKey: null,
        sets: kind,
      },
    ];
  });

  const toAsk = (q: { key: string }) => !replied.has(q.key);
  let room = MAX_QUESTIONS - [...day, ...context].filter(toAsk).length;
  const others = output.questions.filter(
    (q) => !isCodeOwned(q) && (!toAsk(q) || room-- > 0),
  );
  return [...day, ...others, ...context];
}

function referenceError(output: ParseOutput): string | null {
  // Code rekeys the place and company chips, and replaces the place, company
  // and day questions.
  const keys = [
    ...output.items.map((item) => item.key),
    ...output.context
      .filter((chip) => chip.kind === "other")
      .map((chip) => chip.key),
    ...output.questions
      .filter((q) => !isCodeOwned(q))
      .map((question) => question.key),
  ];
  const reserved = keys.find((k) => RESERVED_KEYS.includes(k));
  if (reserved) return `"${reserved}" is reserved`;
  const duplicate = keys.find((k, i) => keys.indexOf(k) !== i);
  if (duplicate) return `duplicate key "${duplicate}"`;

  const items = new Map(output.items.map((item) => [item.key, item]));
  for (const item of output.items) {
    if (item.parentKey === null) continue;
    const parent = items.get(item.parentKey);
    if (!parent || parent.parentKey !== null || parent === item) {
      return `item "${item.key}" must name a main item as its parent`;
    }
  }

  for (const question of output.questions) {
    if (question.itemKey !== null && !items.has(question.itemKey)) {
      return `question "${question.key}" names a missing item`;
    }
    const aboutAnItem = question.itemKey !== null;
    const answersFit = (fits: (answer: string) => boolean) =>
      question.answers.every(fits);
    switch (question.sets) {
      case "quantity":
        if (!aboutAnItem || !answersFit(isQuantity)) {
          return `quantity question "${question.key}" needs an item and positive numbers`;
        }
        break;
      case "portion":
        if (!aboutAnItem || !answersFit(isPortion)) {
          return `portion question "${question.key}" needs an item and portions`;
        }
        break;
      case "partOfDay":
        if (aboutAnItem || !answersFit(isPartOfDayAnswer)) {
          return `part-of-day question "${question.key}" needs no item, and parts of the day or "now"`;
        }
        break;
    }
  }
  return null;
}

function isQuantity(answer: string): boolean {
  const number = Number(answer);
  return /^\d+(\.\d+)?$/.test(answer) && number > 0 && number <= 100;
}

function isPortion(answer: string): boolean {
  return (PORTIONS as readonly string[]).includes(answer);
}

function isPartOfDayAnswer(answer: string): boolean {
  return (
    answer === "now" || (PARTS_OF_DAY as readonly string[]).includes(answer)
  );
}

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10;
}
