import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, userEvent } from "@testing-library/react-native";
import { Stack } from "expo-router";
import { renderRouter, testRouter } from "expo-router/testing-library";
import { StyleSheet, Text } from "react-native";

import { signUpDay } from "@/lib/auth";
import { listBodyweights } from "@/lib/data/bodyweight";
import {
  type DayMeal,
  getUnfinishedMeal,
  listCompletedDays,
  listMeals,
} from "@/lib/data/meal-room";

import { MealRoomScreen } from "./meal-room-screen";
import { lockToLandscape } from "./orientation";
import { WeeklyMealsScreen } from "./weekly-meals-screen";

// Factories, so Jest never loads the real modules: they need Supabase's keys.
jest.mock("@/lib/data/meal-room", () => ({
  listMeals: jest.fn(),
  listCompletedDays: jest.fn(),
  markDay: jest.fn(),
  getUnfinishedMeal: jest.fn(),
}));
jest.mock("@/lib/data/meal-log", () => ({ getLoggedMeal: jest.fn() }));
jest.mock("@/lib/data/bodyweight", () => ({ listBodyweights: jest.fn() }));
jest.mock("@/lib/auth", () => ({ signUpDay: jest.fn() }));
jest.mock("./orientation", () => ({ lockToLandscape: jest.fn() }));

function meal(
  day: string,
  name: string,
  minute: number,
  kcal: number,
  partOfDay: DayMeal["partOfDay"] = null,
): DayMeal {
  return {
    id: `${day}-${name}`,
    day,
    minute,
    partOfDay,
    name,
    mainItems: [],
    items: [
      {
        quantity: 1,
        portion: "normal",
        nutrition: { kcal, proteinG: 20.4, carbsG: 50, fatG: 10 },
      },
    ],
  };
}

let meals: DayMeal[];
let completedDays: string[];
const unlock = jest.fn();

// Today is Wednesday 25 November 2026. Signed up on Wednesday 18 November, so
// the Weight Room's oldest week starts on Monday 9 November.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 10, 25, 21, 0) });
  // In logging order: Tuesday's dinner was logged before its breakfast.
  meals = [
    meal("2026-11-23", "Lunch", 13 * 60, 600),
    meal("2026-11-24", "Dinner", 20 * 60, 1000, "evening"),
    meal("2026-11-24", "Breakfast", 8 * 60 + 30, 250),
    meal("2026-11-25", "Brunch", 13 * 60, 700),
  ];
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
  jest.mocked(getUnfinishedMeal).mockResolvedValue(null);
  jest.mocked(listBodyweights).mockResolvedValue([]);
  jest.mocked(signUpDay).mockResolvedValue("2026-11-18");
  jest.mocked(lockToLandscape).mockReturnValue(unlock);
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

async function renderWeeklyMeals(initialUrl = "/weekly-meals") {
  // With gcTime Infinity, TanStack schedules no cleanup timer to outlive the test.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return renderRouter(
    {
      _layout: () => (
        <QueryClientProvider client={queryClient}>
          <Stack />
        </QueryClientProvider>
      ),
      "weekly-meals": WeeklyMealsScreen,
      "meal-room": MealRoomScreen,
      "meal-details": () => <Text>The Meal details view</Text>,
    },
    { initialUrl },
  );
}

const button = (name: string | RegExp) => screen.findByRole("button", { name });
const press = async (name: string | RegExp) =>
  userEvent.press(await button(name));
const timegrid = () => screen.findByRole("switch", { name: "Timegrid" });
const hours = () =>
  screen.queryAllByText(/^\d\d:00$/).map((label) => label.props.children);
const chips = () =>
  screen
    .getAllByRole("button", { name: /^(Breakfast|Brunch|Lunch|Dinner), / })
    .map((chip) => chip.props.accessibilityLabel);

// First, since the switch is remembered for as long as the app runs.
test("Timegrid is off at start, puts meals at their time, and is remembered", async () => {
  await renderWeeklyMeals("/meal-room");
  await press("Week");
  await button("Lunch, 13:00");
  expect(await timegrid()).not.toBeChecked();
  // The only full hour in sight is a meal's own.
  expect(screen.queryByText("06:00")).toBeNull();

  await userEvent.press(await timegrid());
  expect(await timegrid()).toBeChecked();
  // Every 2 hours, one empty band around the week's meals.
  expect(hours()).toEqual(
    expect.arrayContaining(["06:00", "08:00", "20:00", "22:00"]),
  );
  expect(screen.queryByText("04:00")).toBeNull();
  const topOf = async (name: string) =>
    StyleSheet.flatten((await button(name)).props.style).top;
  expect(await topOf("Lunch, 13:00")).toBe(await topOf("Brunch, 13:00"));
  expect(await topOf("Breakfast, 08:30")).toBeLessThan(
    await topOf("Lunch, 13:00"),
  );
  expect(await topOf("Dinner, Evening")).toBeGreaterThan(
    await topOf("Lunch, 13:00"),
  );

  await press("Back");
  await press("Week");
  expect(await timegrid()).toBeChecked();
  expect(await screen.findByText("06:00")).toBeOnTheScreen();

  await userEvent.press(await timegrid());
  expect(await timegrid()).not.toBeChecked();
  expect(screen.queryByText("06:00")).toBeNull();
});

test("opens on the current week, each day with its totals and its meals in time order", async () => {
  await renderWeeklyMeals();

  expect(await screen.findByText("Nov 23 – Nov 29")).toBeOnTheScreen();
  expect(
    await button(
      "Tuesday, November 24, 2 meals, ≈ 1,250 kcal, P:41 C:100 F:20",
    ),
  ).toHaveTextContent("Tue 242 meals · ≈ 1,250 kcalP:41 C:100 F:20");
  expect(
    await button("Monday, November 23, 1 meal, ≈ 600 kcal, P:20 C:50 F:10"),
  ).toBeOnTheScreen();
  expect(chips()).toEqual([
    "Lunch, 13:00",
    "Breakfast, 08:30",
    "Dinner, Evening",
    "Brunch, 13:00",
  ]);
  expect(await button("Dinner, Evening")).toHaveTextContent("DinnerEvening");
});

test("the arrows step through the weeks, from the Weight Room's oldest to the current one", async () => {
  await renderWeeklyMeals();
  await screen.findByText("Nov 23 – Nov 29");
  expect(await button("Next week")).toBeDisabled();

  await press("Previous week");
  expect(await screen.findByText("Nov 16 – Nov 22")).toBeOnTheScreen();
  expect(
    await button("Monday, November 16, 0 meals, ≈ 0 kcal, P:0 C:0 F:0"),
  ).toBeOnTheScreen();

  await press("Previous week");
  expect(await screen.findByText("Nov 9 – Nov 15")).toBeOnTheScreen();
  expect(await button("Previous week")).toBeDisabled();

  await press("Next week");
  expect(await screen.findByText("Nov 16 – Nov 22")).toBeOnTheScreen();
});

test("completed days are light green; future days are grey, without totals, and don't open", async () => {
  completedDays = ["2026-11-24"];
  await renderWeeklyMeals();

  const completed = await button(/^Tuesday, November 24, completed, 2 meals/);
  expect(completed).toHaveStyle({ backgroundColor: "#e3f6e9" });
  expect(await button(/^Monday, November 23, 1 meal/)).toHaveStyle({
    backgroundColor: "#f6f7fa",
  });
  const future = await button("Thursday, November 26");
  expect(future).toHaveStyle({ backgroundColor: "#eeeeee" });
  expect(future).toHaveTextContent("Thu 26");
  expect(future).toBeDisabled();
  // The columns under the headers follow their day.
  const [monday, tuesday, , thursday] = screen.getAllByTestId("column");
  expect(monday).toHaveStyle({ backgroundColor: "#f6f7fa" });
  expect(tuesday).toHaveStyle({ backgroundColor: "#e3f6e9" });
  expect(thursday).toHaveStyle({ backgroundColor: "#eeeeee" });
});

test("a header opens its day in the Meal Room, in portrait; back returns to the week in landscape", async () => {
  const router = await renderWeeklyMeals("/weekly-meals?week=2026-11-16");
  expect(lockToLandscape).toHaveBeenCalledTimes(1);
  expect(unlock).not.toHaveBeenCalled();

  await press(/^Tuesday, November 17/);
  expect(await screen.findByText("Tue, Nov 17")).toBeOnTheScreen();
  expect(router.getPathnameWithParams()).toBe("/meal-room?day=2026-11-17");
  expect(unlock).toHaveBeenCalledTimes(1);

  await testRouter.back();
  expect(await screen.findByText("Nov 16 – Nov 22")).toBeOnTheScreen();
  expect(lockToLandscape).toHaveBeenCalledTimes(2);
});

test("a meal opens its Meal details view", async () => {
  const router = await renderWeeklyMeals();

  await press("Dinner, Evening");

  expect(await screen.findByText("The Meal details view")).toBeOnTheScreen();
  expect(router.getSearchParams()).toEqual({ id: "2026-11-24-Dinner" });
});

test("Back returns to the Meal Room, in portrait", async () => {
  await renderWeeklyMeals("/meal-room");
  expect(lockToLandscape).not.toHaveBeenCalled();
  await press("Week");
  await screen.findByText("Nov 23 – Nov 29");

  await press("Back");

  expect(await screen.findByText("Today")).toBeOnTheScreen();
  expect(unlock).toHaveBeenCalledTimes(1);
});

test("says so when the meals can't load", async () => {
  jest.mocked(listMeals).mockRejectedValue(new Error("Network request failed"));
  await renderWeeklyMeals();

  expect(
    await screen.findByText("Couldn't load your meals."),
  ).toBeOnTheScreen();
  // No totals that would read as an empty day.
  expect(await button("Monday, November 23")).toHaveTextContent("Mon 23");
});
