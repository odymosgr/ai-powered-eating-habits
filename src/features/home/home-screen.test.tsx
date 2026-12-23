import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen, userEvent } from "@testing-library/react-native";
import { Stack } from "expo-router";
import { renderRouter, testRouter } from "expo-router/testing-library";
import { Text } from "react-native";

import {
  type DayMeal,
  listCompletedDays,
  listMeals,
  markDay,
} from "@/lib/data/meal-room";

import { HomeScreen } from "./home-screen";

// A factory, so Jest never loads the real module: it needs Supabase's keys.
jest.mock("@/lib/data/meal-room", () => ({
  listMeals: jest.fn(),
  listCompletedDays: jest.fn(),
  markDay: jest.fn(),
}));

const TODAY = "2026-11-27";
const YESTERDAY = "2026-11-26";

function meal(day: string, kcal: number): DayMeal {
  return {
    id: `${day} ${kcal}`,
    day,
    minute: 13 * 60,
    partOfDay: null,
    name: "Lunch",
    mainItems: ["Carbonara"],
    items: [
      {
        quantity: 1,
        portion: "normal",
        nutrition: { kcal, proteinG: 20.4, carbsG: 50, fatG: 15 },
      },
    ],
  };
}

let meals: DayMeal[];
let completedDays: string[];

// Today is Friday 27 November 2026.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 10, 27, 21, 0) });
  meals = [meal(YESTERDAY, 500), meal(TODAY, 600), meal(TODAY, 650)];
  completedDays = [];
  jest
    .mocked(listMeals)
    .mockImplementation(async (from, to) =>
      meals.filter(({ day }) => day >= from && day <= to),
    );
  jest
    .mocked(listCompletedDays)
    .mockImplementation(async (from, to) =>
      completedDays.filter((day) => day >= from && day <= to),
    );
  jest.mocked(markDay).mockImplementation(async ({ day, completed }) => {
    completedDays = completedDays.filter((other) => other !== day);
    if (completed) completedDays.push(day);
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

async function renderHome() {
  // With gcTime Infinity, TanStack schedules no cleanup timer to outlive the test.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return renderRouter({
    _layout: () => (
      <QueryClientProvider client={queryClient}>
        <Stack />
      </QueryClientProvider>
    ),
    index: HomeScreen,
    "meal-logger": () => <Text>The Meal Logger</Text>,
    "meal-room": () => <Text>The Meal Room</Text>,
    "weight-room": () => <Text>The Weight Room</Text>,
  });
}

const button = (name: string | RegExp) => screen.findByRole("button", { name });
const press = async (name: string | RegExp) =>
  userEvent.press(await button(name));
const unmarked = (label: string) =>
  button(new RegExp(`^${label}, .*, Tap to mark completed$`));
const marked = (label: string) =>
  button(new RegExp(`^${label}, .*, Completed$`));
const green = { backgroundColor: "#e3f6e9" };

test.each([
  ["Log a meal", "The Meal Logger"],
  ["Meal Room", "The Meal Room"],
  ["Weight Room", "The Weight Room"],
])("'%s' opens its screen", async (name, opened) => {
  await renderHome();

  await press(name);

  expect(await screen.findByText(opened)).toBeOnTheScreen();
});

test("each tile shows its day's meals, totals and state", async () => {
  completedDays = [YESTERDAY];
  await renderHome();

  const yesterday = await marked("Yesterday");
  expect(yesterday).toHaveTextContent(
    "Yesterday1 meal · ≈ 500 kcalP:20 C:50 F:15Completed",
  );
  expect(yesterday).toHaveStyle(green);
  const today = await unmarked("Today");
  expect(today).toHaveTextContent(
    "Today2 meals · ≈ 1,250 kcalP:41 C:100 F:30Tap to mark completed",
  );
  expect(today).not.toHaveStyle(green);
});

test.each([
  ["Yesterday", YESTERDAY, "Thursday", "November 26\n1 meal · ≈ 500 kcal"],
  ["Today", TODAY, "Friday", "November 27\n2 meals · ≈ 1,250 kcal"],
])(
  "a tap on %s marks it, after a confirmation",
  async (label, day, weekday, message) => {
    await renderHome();

    await userEvent.press(await unmarked(label));
    expect(screen.getByText(`Mark ${weekday} completed?`)).toBeOnTheScreen();
    expect(screen.getByText(message)).toBeOnTheScreen();
    expect(markDay).not.toHaveBeenCalled();

    await press("Mark completed");
    expect(
      await screen.findByText(`${weekday} is completed`),
    ).toBeOnTheScreen();
    await press("OK");

    expect(await marked(label)).toHaveStyle(green);
    expect(completedDays).toEqual([day]);
  },
);

test.each([
  ["Yesterday", "Thursday", TODAY],
  ["Today", "Friday", YESTERDAY],
])(
  "a tap on %s when completed unmarks it, after a confirmation",
  async (label, weekday, stillCompleted) => {
    completedDays = [YESTERDAY, TODAY];
    await renderHome();

    await userEvent.press(await marked(label));
    expect(screen.getByText(`Unmark ${weekday}?`)).toBeOnTheScreen();
    expect(markDay).not.toHaveBeenCalled();

    await press("Unmark");

    expect(await unmarked(label)).not.toHaveStyle(green);
    expect(completedDays).toEqual([stillCompleted]);
  },
);

test("a day with no meals is confirmed as a fasting day", async () => {
  meals = [];
  await renderHome();

  await press("Today, 0 meals, ≈ 0 kcal, P:0 C:0 F:0, Tap to mark completed");

  expect(screen.getByText("Fasting day")).toBeOnTheScreen();
});

test("a mark that can't be saved says so, and tries again as the same mark", async () => {
  jest.mocked(markDay).mockRejectedValueOnce(new Error("No network"));
  await renderHome();

  await userEvent.press(await unmarked("Today"));
  await press("Mark completed");
  expect(await screen.findByText("Couldn't save")).toBeOnTheScreen();

  await press("Try again");
  expect(await screen.findByText("Friday is completed")).toBeOnTheScreen();
  const [first, second] = jest.mocked(markDay).mock.calls;
  expect(second[0]).toEqual(first[0]);
});

test("while one day is being saved, neither can be marked", async () => {
  let finishSaving = () => {};
  jest.mocked(markDay).mockReturnValueOnce(
    new Promise((resolve) => {
      finishSaving = resolve;
    }),
  );
  await renderHome();

  await userEvent.press(await unmarked("Yesterday"));
  await press("Mark completed");
  expect(await unmarked("Yesterday")).toBeBusy();
  expect(await unmarked("Today")).toBeDisabled();

  await act(async () => finishSaving());
  await press("OK");
  expect(await unmarked("Today")).toBeEnabled();
});

test("a meal logged into a completed day shows on return, the day unmarked", async () => {
  completedDays = [TODAY];
  await renderHome();
  await marked("Today");

  await press("Log a meal");
  await screen.findByText("The Meal Logger");
  // As Done does.
  meals = [...meals, meal(TODAY, 100)];
  completedDays = [];
  await testRouter.back();

  expect(
    await button(/^Today, 3 meals, ≈ 1,350 kcal, .*, Tap to mark completed$/),
  ).toBeOnTheScreen();
});

test("says so when a day's meals or state can't load, and it can't be marked", async () => {
  jest.mocked(listMeals).mockRejectedValue(new Error("No network"));
  jest.mocked(listCompletedDays).mockRejectedValue(new Error("No network"));
  await renderHome();

  const today = await button(
    "Today, Couldn't load your meals., Couldn't load if this day is completed.",
  );
  expect(today).toBeDisabled();
});
