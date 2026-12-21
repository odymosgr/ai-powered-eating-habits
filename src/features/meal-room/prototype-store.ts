// PROTOTYPE, throwaway: an in-memory fortnight of fake meals for the Meal Room,
// Weekly Meals and home prototypes. Nothing is saved; a reload starts over.
import { useSyncExternalStore } from "react";

import type { LoggedMeal } from "@/lib/data/meal-log";

export type PartOfDay =
  "morning" | "lunchtime" | "afternoon" | "evening" | "lateNight";

export type FakeMeal = {
  id: string;
  // Days before today: 0 is today.
  daysAgo: number;
  name: string;
  mains: string[];
  kcal: number;
  p: number;
  c: number;
  f: number;
  // Minutes after midnight. An approximate time sits at its band's middle.
  minute: number;
  partOfDay: PartOfDay | null;
  place: string;
  company: string;
  comment: string;
  // Order of logging, to sort approximate meals in the same band.
  loggedOrder: number;
};

export const PART_LABELS: Record<PartOfDay, string> = {
  morning: "Morning",
  lunchtime: "Lunchtime",
  afternoon: "Afternoon",
  evening: "Evening",
  lateNight: "Late night",
};

// Band middles, as Done stores them (05–11, 11–15, 15–18, 18–22, 22–05).
const MIDDLE: Record<PartOfDay, number> = {
  morning: 8 * 60,
  lunchtime: 13 * 60,
  afternoon: 16 * 60 + 30,
  evening: 20 * 60,
  lateNight: 23 * 60 + 30,
};

const COMMENTS = [
  "Nice one, thanks for logging it right away!",
  "Every log makes your habits clearer. Keep going!",
  "Logged and counted. Good job.",
];

let order = 0;
let nextId = 0;
function meal(
  daysAgo: number,
  when: string | PartOfDay,
  name: string,
  mains: string[],
  kcal: number,
  macros: [number, number, number],
  place = "At home",
  company = "Alone",
): FakeMeal {
  const approx = !when.includes(":");
  const minute = approx
    ? MIDDLE[when as PartOfDay]
    : Number(when.slice(0, 2)) * 60 + Number(when.slice(3));
  return {
    id: `m${nextId++}`,
    daysAgo,
    name,
    mains,
    kcal,
    p: macros[0],
    c: macros[1],
    f: macros[2],
    minute,
    partOfDay: approx ? (when as PartOfDay) : null,
    place,
    company,
    comment: COMMENTS[nextId % COMMENTS.length],
    loggedOrder: order++,
  };
}

// Each day tests a layout case: a normal day, one meal at night, a grazing
// day, two approximate meals in one band, a fasting day, an early bird...
const SEED: FakeMeal[] = [
  // Today: normal, still going.
  meal(
    0,
    "08:10",
    "Breakfast",
    ["Greek yogurt", "Oats", "Honey"],
    420,
    [24, 52, 11],
  ),
  meal(
    0,
    "lunchtime",
    "Lunch",
    ["Chicken souvlaki pita", "Fries"],
    780,
    [38, 82, 31],
    "At work",
    "With colleagues",
  ),
  meal(
    0,
    "11:05",
    "Coffee break",
    ["Freddo cappuccino"],
    90,
    [4, 8, 4],
    "At work",
    "With colleagues",
  ),
  // Yesterday: a single late meal (OMAD).
  meal(
    1,
    "20:40",
    "Dinner",
    ["Carbonara", "Garlic bread", "Red wine"],
    1650,
    [62, 160, 78],
    "At a restaurant",
    "With friends",
  ),
  // 2 days ago: grazing, many meals.
  meal(2, "07:30", "Breakfast", ["Toast", "Eggs", "Butter"], 520, [28, 40, 26]),
  meal(2, "10:00", "Snack", ["Banana"], 105, [1, 27, 0], "At work"),
  meal(2, "11:15", "Snack", ["Protein bar"], 210, [20, 22, 7], "At work"),
  meal(
    2,
    "13:20",
    "Lunch",
    ["Lentil soup", "Feta", "Bread"],
    640,
    [32, 78, 20],
    "At work",
    "With colleagues",
  ),
  meal(2, "16:00", "Snack", ["Handful of almonds"], 170, [6, 6, 15], "At work"),
  meal(2, "17:10", "Snack", ["Apple"], 95, [0, 25, 0], "On the go"),
  meal(
    2,
    "20:30",
    "Dinner",
    ["Grilled salmon", "Rice", "Salad"],
    720,
    [45, 70, 26],
    "At home",
    "With family",
  ),
  meal(2, "23:10", "Late snack", ["Chocolate", "Milk"], 330, [9, 38, 16]),
  // 3 days ago: two approximate meals in the same band, logged at night.
  meal(3, "morning", "Breakfast", ["Toast", "Cheese"], 380, [18, 40, 16]),
  meal(3, "morning", "Coffee", ["Latte"], 150, [8, 12, 8]),
  meal(
    3,
    "evening",
    "Dinner",
    ["Pastitsio", "Salad"],
    890,
    [40, 70, 48],
    "At home",
    "With family",
  ),
  // 4 days ago: fasting day (marked completed, no meals).
  // 5 days ago: early bird and a midnight snack, wide spread.
  meal(5, "05:40", "Pre-gym", ["Banana", "Black coffee"], 110, [1, 28, 0]),
  meal(
    5,
    "09:00",
    "Post-gym",
    ["Protein shake", "Oats"],
    450,
    [40, 50, 8],
    "At the gym",
  ),
  meal(
    5,
    "14:00",
    "Lunch",
    ["Burger", "Fries", "Cola"],
    1250,
    [45, 140, 55],
    "At a restaurant",
    "With friends",
  ),
  meal(5, "00:30", "Midnight snack", ["Cereal", "Milk"], 300, [10, 50, 6]),
  // 6 days ago: two meals.
  meal(
    6,
    "12:30",
    "Brunch",
    ["Omelette", "Toast", "Orange juice"],
    690,
    [34, 60, 32],
    "At a café",
    "With friends",
  ),
  meal(6, "19:45", "Dinner", ["Chicken", "Potatoes"], 760, [52, 64, 30]),
  // Last week, read-only days.
  meal(7, "08:00", "Breakfast", ["Yogurt", "Granola"], 400, [20, 50, 12]),
  meal(
    7,
    "13:30",
    "Lunch",
    ["Gyros plate"],
    950,
    [45, 90, 45],
    "At a restaurant",
    "With friends",
  ),
  meal(8, "lunchtime", "Lunch", ["Spanakopita"], 520, [14, 45, 30]),
  meal(
    8,
    "21:00",
    "Dinner",
    ["Pizza"],
    1100,
    [45, 120, 45],
    "At home",
    "With friends",
  ),
  meal(9, "09:15", "Breakfast", ["Eggs", "Avocado toast"], 560, [26, 40, 32]),
  meal(
    10,
    "20:00",
    "Dinner",
    ["Moussaka"],
    850,
    [35, 50, 55],
    "At home",
    "With family",
  ),
];

export const BODYWEIGHTS: Record<number, number | undefined> = {
  0: 81.6,
  1: 81.9,
  2: 81.4,
  3: 81.7,
  5: 82.0,
  6: 81.8,
  7: 82.1,
  9: 82.3,
};

// The unfinished log thread: today, started at 16:10.
export const UNFINISHED = { daysAgo: 0, minute: 16 * 60 + 10 };

// timegrid: Weekly Meals' switch, kept for the app run, off at start. The
// real app may keep it per user.
type State = { meals: FakeMeal[]; completed: Set<number>; timegrid: boolean };
let state: State = {
  meals: SEED,
  completed: new Set([1, 3, 4, 7, 8]),
  timegrid: false,
};
const listeners = new Set<() => void>();
function set(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

export function useStore() {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => state,
  );
}

// Any write to a day unmarks it (plan §3.5).
export function removeMeal(id: string) {
  const m = state.meals.find((x) => x.id === id);
  const completed = new Set(state.completed);
  if (m) completed.delete(m.daysAgo);
  set({ ...state, meals: state.meals.filter((x) => x.id !== id), completed });
}

export function setTimegrid(on: boolean) {
  set({ ...state, timegrid: on });
}

export function setCompleted(daysAgo: number, on: boolean) {
  const completed = new Set(state.completed);
  if (on) completed.add(daysAgo);
  else completed.delete(daysAgo);
  set({ ...state, completed });
}

export function mealsOf(meals: FakeMeal[], daysAgo: number) {
  return meals
    .filter((m) => m.daysAgo === daysAgo)
    .sort((a, b) => a.minute - b.minute || a.loggedOrder - b.loggedOrder);
}

export function totalsOf(meals: FakeMeal[]) {
  return meals.reduce(
    (t, m) => ({
      kcal: t.kcal + m.kcal,
      p: t.p + m.p,
      c: t.c + m.c,
      f: t.f + m.f,
    }),
    { kcal: 0, p: 0, c: 0, f: 0 },
  );
}

export const macros = (t: { p: number; c: number; f: number }) =>
  `P:${Math.round(t.p)} C:${Math.round(t.c)} F:${Math.round(t.f)}`;

export function clock(minute: number) {
  const h = Math.floor(minute / 60) % 24;
  const m = minute % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// A row's time: the part of the day when the time came from it.
export const timeLabel = (m: FakeMeal) =>
  m.partOfDay ? PART_LABELS[m.partOfDay] : clock(m.minute);

export function dateOf(daysAgo: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d;
}

export function dayTitle(daysAgo: number) {
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  return dateOf(daysAgo).toLocaleDateString("en-US", { weekday: "long" });
}

export function dayDate(daysAgo: number) {
  return dateOf(daysAgo).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

// Today and the 6 days before it can be written (plan §3.3).
export const inWindow = (daysAgo: number) => daysAgo >= 0 && daysAgo <= 6;

export function toLoggedMeal(m: FakeMeal): LoggedMeal {
  return {
    id: m.id,
    name: m.name,
    items: m.mains.map((name, i) => ({
      key: `item-${i}`,
      parentKey: null,
      name,
      label: name,
      quantity: 1,
      unit: "serving",
      portion: "normal",
      nutrition: {
        kcal: m.kcal / m.mains.length,
        proteinG: m.p / m.mains.length,
        carbsG: m.c / m.mains.length,
        fatG: m.f / m.mains.length,
      },
    })),
    context: [
      {
        key: "eaten-at",
        kind: "eatenAt",
        label: timeLabel(m),
        status: "stated",
      },
      { key: "place", kind: "place", label: m.place, status: "stated" },
      { key: "company", kind: "company", label: m.company, status: "stated" },
    ],
    questions: [],
    replies: [],
    guessChoices: [],
    comment: m.comment,
  };
}

// For the dialogs: the full weekday, and the date on its own row.
export const weekdayName = (daysAgo: number) =>
  dateOf(daysAgo).toLocaleDateString("en-US", { weekday: "long" });
export const fullDate = (daysAgo: number) =>
  dateOf(daysAgo).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
  });
