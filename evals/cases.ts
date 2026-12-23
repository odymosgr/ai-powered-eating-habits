// The starter eval set (spec #10, Testing Decisions): hand-written meals, each
// with what a good parse lands on. Ranges are wide on purpose: they catch a
// worse prompt or model, not a few calories of drift.
import type { ParseOutput } from "../src/shared/parse-output.ts";
import type { ThreadToParse } from "../src/shared/parse-thread.ts";

import type { Expected } from "./grade.ts";

type Case = {
  description: string;
  // The table shows only the words; the provider and grader read the metadata.
  vars: { words: string };
  metadata: { thread: ThreadToParse; expected: Expected };
};

// Athens is UTC+2 in December, so "08:12" is sent at 06:12Z.
function athens(
  description: string,
  messages: { text: string; at: string }[],
  expected: Expected,
  previousParse: ParseOutput | null = null,
): Case {
  return {
    description,
    vars: { words: messages.map((m) => m.text).join(" / ") },
    metadata: {
      thread: {
        timezone: "Europe/Athens",
        pinnedDay: null,
        replacedMeal: null,
        messages: messages.map((m, i) => ({
          id: `message-${i + 1}`,
          text: m.text,
          sentAt: new Date(`2026-12-07T${m.at}:00+02:00`).toISOString(),
        })),
        previousParse,
        choices: [],
      },
      expected,
    },
  };
}

const eggsAndToast = {
  text: "Two eggs and two slices of toast this morning",
  at: "08:12",
};

// A first parse of eggsAndToast, as the Add more case's previous parse.
const breakfast: ParseOutput = {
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
  ],
  context: [],
  questions: [
    {
      key: "where",
      text: "Where did you eat?",
      itemKey: null,
      sets: "place",
      answers: ["home", "work", "restaurant", "onTheGo", "elsewhere"],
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

const cases: Case[] = [
  athens("Pieces counted, part of the day stated", [eggsAndToast], {
    items: [2, 3],
    partOfDay: "morning",
    kcal: [300, 550],
  }),
  athens(
    "An extra on a main item",
    [{ text: "Bowl of oatmeal with a banana and some honey", at: "07:30" }],
    { items: [2, 3], partOfDay: "morning", kcal: [300, 600] },
  ),
  athens(
    "Lunch with place and company stated",
    [{ text: "Chicken caesar salad at work with colleagues", at: "13:10" }],
    { items: [1, 4], partOfDay: "lunchtime", kcal: [350, 850] },
  ),
  athens(
    "Restaurant dinner with a caloric drink",
    [
      {
        text: "Spaghetti carbonara at a restaurant with friends, and a glass of red wine",
        at: "21:00",
      },
    ],
    { items: [2, 3], partOfDay: "evening", kcal: [600, 1500] },
  ),
  athens("A small snack", [{ text: "A handful of almonds", at: "16:00" }], {
    items: [1, 1],
    partOfDay: "afternoon",
    kcal: [80, 250],
  }),
  athens(
    "Yesterday's dinner, logged the next morning",
    [
      {
        text: "Yesterday's dinner: grilled salmon, rice and broccoli",
        at: "09:00",
      },
    ],
    { items: [3, 4], partOfDay: "evening", kcal: [400, 950] },
  ),
  athens(
    "A clock time in the words",
    [
      {
        text: "Two slices of pepperoni pizza and a coke at 23:30",
        at: "23:45",
      },
    ],
    { items: [2, 2], partOfDay: "lateNight", kcal: [550, 950] },
  ),
  athens(
    "A hint at another time asks when",
    [{ text: "Had a big burrito earlier", at: "20:30" }],
    { items: [1, 2], partOfDay: "asked", kcal: [600, 1400] },
  ),
  athens(
    "No time in the words takes the log time",
    [{ text: "Cappuccino and a croissant", at: "10:00" }],
    { items: [2, 3], partOfDay: "morning", kcal: [300, 600] },
  ),
  athens(
    "Vague amounts set the portion",
    [
      {
        text: "Greek yogurt with a lot of honey and some walnuts",
        at: "15:30",
      },
    ],
    { items: [2, 3], partOfDay: "afternoon", kcal: [250, 750] },
  ),
  athens(
    "An amount the words don't give is asked, not shown",
    [{ text: "Some eggs and rice", at: "12:30" }],
    {
      items: [2, 3],
      partOfDay: "lunchtime",
      kcal: [200, 700],
      asksAmountOf: ["egg"],
    },
  ),
  athens(
    "Add more keeps the previous keys",
    [eggsAndToast, { text: "Also a cappuccino", at: "08:14" }],
    {
      items: [3, 5],
      partOfDay: "morning",
      kcal: [350, 750],
      keepsKeys: { eggs: "egg", toast: "toast" },
    },
    breakfast,
  ),
];

export default cases;
