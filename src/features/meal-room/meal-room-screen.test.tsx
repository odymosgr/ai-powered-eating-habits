import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen, userEvent } from "@testing-library/react-native";
import { Stack } from "expo-router";
import { renderRouter, testRouter } from "expo-router/testing-library";
import { Text } from "react-native";

import { signUpDay } from "@/lib/auth";
import { listBodyweights } from "@/lib/data/bodyweight";
import { getLoggedMeal, type LoggedMeal } from "@/lib/data/meal-log";
import {
  type DayMeal,
  getUnfinishedMeal,
  listCompletedDays,
  listMeals,
  markDay,
} from "@/lib/data/meal-room";

import { MealDetailsScreen } from "./meal-details-screen";
import { MealRoomScreen } from "./meal-room-screen";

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

// Toast with butter, and a coffee: 189 kcal, protein 6.3 g, carbs 30 g, fat 5.075 g.
const breakfast: DayMeal = {
  id: "breakfast",
  day: "2026-11-27",
  minute: 8 * 60 + 30,
  partOfDay: null,
  name: "Breakfast",
  mainItems: ["Toast", "Coffee"],
  items: [
    {
      quantity: 2,
      portion: null,
      nutrition: { kcal: 80, proteinG: 3, carbsG: 15, fatG: 1 },
    },
    {
      quantity: 1,
      portion: "small",
      nutrition: { kcal: 36, proteinG: 0, carbsG: 0, fatG: 4.1 },
    },
    {
      quantity: 1,
      portion: "normal",
      nutrition: { kcal: 2, proteinG: 0.3, carbsG: 0, fatG: 0 },
    },
  ],
};
// 1,000 kcal, protein 40.4 g, carbs 100 g, fat 30 g.
const dinner: DayMeal = {
  id: "dinner",
  day: "2026-11-27",
  minute: 20 * 60,
  partOfDay: "evening",
  name: "Dinner",
  mainItems: ["Carbonara"],
  items: [
    {
      quantity: 1,
      portion: "normal",
      nutrition: { kcal: 1000, proteinG: 40.4, carbsG: 100, fatG: 30 },
    },
  ],
};
const breakfastCard =
  "08:30, Breakfast, ≈ 189 kcal, Toast, Coffee, P:6 C:30 F:5";
const dinnerCard = "Evening, Dinner, ≈ 1,000 kcal, Carbonara, P:40 C:100 F:30";

let mealsByDay: Record<string, DayMeal[]>;
let completedDays: string[];

// Today is Friday 27 November 2026. Signed up on Wednesday 18 November, so the
// Weight Room's oldest week starts on Monday 9 November.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 10, 27, 21, 0) });
  mealsByDay = {};
  jest
    .mocked(listMeals)
    .mockImplementation(async (from, to) =>
      Object.entries(mealsByDay).flatMap(([day, meals]) =>
        day >= from && day <= to ? meals : [],
      ),
    );
  completedDays = [];
  jest
    .mocked(listCompletedDays)
    .mockImplementation(async (from, to) =>
      completedDays.filter((day) => day >= from && day <= to),
    );
  jest.mocked(markDay).mockImplementation(async ({ day, completed }) => {
    completedDays = completedDays.filter((other) => other !== day);
    if (completed) completedDays.push(day);
  });
  jest.mocked(getUnfinishedMeal).mockResolvedValue(null);
  jest.mocked(listBodyweights).mockResolvedValue([]);
  jest.mocked(signUpDay).mockResolvedValue("2026-11-18");
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

async function renderMealRoom(initialUrl = "/meal-room") {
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
      "meal-room": MealRoomScreen,
      "meal-details": MealDetailsScreen,
      "meal-logger": () => <Text>The Meal Logger</Text>,
      "weight-room": () => <Text>The Weight Room</Text>,
    },
    { initialUrl },
  );
}

const card = (name: string | RegExp) => screen.findByRole("button", { name });
const previousDay = () => screen.getByRole("button", { name: "Previous day" });
const nextDay = () => screen.getByRole("button", { name: "Next day" });
const markBar = () => card(/^Mark day completed/);
const completedBar = () => card(/^Day completed/);
const press = async (name: string) =>
  userEvent.press(await screen.findByRole("button", { name }));
const mealCards = () =>
  screen
    .getAllByRole("button", { name: /^\d\d:\d\d|^Evening/ })
    .map((button) => button.props.accessibilityLabel);

test("opens on today, and the arrows step through the days", async () => {
  mealsByDay = {
    "2026-11-27": [breakfast],
    "2026-11-25": [{ ...dinner, day: "2026-11-25" }],
  };
  await renderMealRoom();

  expect(await card(breakfastCard)).toBeOnTheScreen();
  expect(screen.getByText("Today")).toBeOnTheScreen();
  expect(screen.getByText("Fri, Nov 27")).toBeOnTheScreen();
  expect(nextDay()).toBeDisabled();

  await userEvent.press(previousDay());
  expect(await screen.findByText("Yesterday")).toBeOnTheScreen();
  expect(screen.getByText("Thu, Nov 26")).toBeOnTheScreen();

  await userEvent.press(previousDay());
  expect(await card(dinnerCard)).toBeOnTheScreen();
  expect(screen.getByText("Wednesday")).toBeOnTheScreen();
  expect(screen.getByText("Wed, Nov 25")).toBeOnTheScreen();

  await userEvent.press(nextDay());
  expect(await screen.findByText("Yesterday")).toBeOnTheScreen();
});

test("the arrows stop at the Weight Room's oldest week", async () => {
  await renderMealRoom("/meal-room?day=2026-11-10");

  expect(await screen.findByText("Tue, Nov 10")).toBeOnTheScreen();
  await userEvent.press(previousDay());

  expect(await screen.findByText("Mon, Nov 9")).toBeOnTheScreen();
  expect(previousDay()).toBeDisabled();
});

test.each([
  ["2027-01-01", "Fri, Nov 27"],
  ["2020-01-01", "Mon, Nov 9"],
  ["nonsense", "Fri, Nov 27"],
])("opened with the day %s, shows %s", async (day, shown) => {
  await renderMealRoom(`/meal-room?day=${day}`);

  expect(await screen.findByText(shown)).toBeOnTheScreen();
});

test("a card shows its time, name and kcal, then its main items and macros", async () => {
  mealsByDay = { "2026-11-27": [breakfast, dinner] };
  await renderMealRoom();

  expect(await card(breakfastCard)).toHaveTextContent(
    "08:30 · Breakfast · ≈ 189 kcalToast · Coffee · P:6 C:30 F:5",
  );
  // A time that came from a part of the day shows the part.
  expect(await card(dinnerCard)).toHaveTextContent(
    "Evening · Dinner · ≈ 1,000 kcalCarbonara · P:40 C:100 F:30",
  );
});

test("the timeline has an hour every 2 hours, one empty band around the meals", async () => {
  mealsByDay = { "2026-11-27": [breakfast] };
  await renderMealRoom();
  await card(breakfastCard);

  expect(
    screen.getAllByText(/^\d\d:00$/).map((label) => label.props.children),
  ).toEqual(["06:00", "08:00", "10:00", "12:00"]);
});

test("the bottom bar totals the day", async () => {
  mealsByDay = { "2026-11-27": [breakfast, dinner] };
  await renderMealRoom();

  expect(await screen.findByText("≈ 1,189 kcal")).toBeOnTheScreen();
  expect(screen.getByText("P:47 C:130 F:35")).toBeOnTheScreen();
});

test("a day with no meals says so, with empty totals", async () => {
  await renderMealRoom();

  expect(
    await screen.findByText("No meals logged for this day."),
  ).toBeOnTheScreen();
  expect(screen.getByText("≈ 0 kcal")).toBeOnTheScreen();
});

test("says so when the meals can't load", async () => {
  jest.mocked(listMeals).mockRejectedValue(new Error("Network request failed"));
  await renderMealRoom();

  expect(
    await screen.findByText("Couldn't load your meals."),
  ).toBeOnTheScreen();
  expect(screen.queryByText("No meals logged for this day.")).toBeNull();
});

describe("the unfinished meal", () => {
  // 16:10 in Athens.
  const unfinished = {
    startedAt: "2026-11-27T14:10:00+00:00",
    timezone: "Europe/Athens",
    pinnedDay: null,
    replaced: null,
  };

  test("sits at the time it was started, in no total, and opens the Meal Logger", async () => {
    // In logging order: dinner was logged first.
    mealsByDay = { "2026-11-27": [dinner, breakfast] };
    jest.mocked(getUnfinishedMeal).mockResolvedValue(unfinished);
    await renderMealRoom();

    const unfinishedCard = await card("16:10, Unfinished meal");
    expect(mealCards()).toEqual([
      breakfastCard,
      "16:10, Unfinished meal",
      dinnerCard,
    ]);
    expect(screen.getByText("≈ 1,189 kcal")).toBeOnTheScreen();

    await userEvent.press(unfinishedCard);
    expect(await screen.findByText("The Meal Logger")).toBeOnTheScreen();
  });

  test("shows only on the day it was started, by its own timezone's clock", async () => {
    // Already Friday in Athens, still Thursday in UTC.
    jest.mocked(getUnfinishedMeal).mockResolvedValue({
      startedAt: "2026-11-26T22:30:00+00:00",
      timezone: "Europe/Athens",
      pinnedDay: null,
      replaced: null,
    });
    await renderMealRoom();

    expect(await card("00:30, Unfinished meal")).toBeOnTheScreen();
    await userEvent.press(previousDay());

    expect(
      await screen.findByText("No meals logged for this day."),
    ).toBeOnTheScreen();
  });
});

test("a pinned unfinished meal shows on its pinned day, at the time it was started", async () => {
  jest.mocked(getUnfinishedMeal).mockResolvedValue({
    startedAt: "2026-11-27T14:10:00+00:00",
    timezone: "Europe/Athens",
    pinnedDay: "2026-11-26",
    replaced: null,
  });
  await renderMealRoom();

  expect(
    await screen.findByText("No meals logged for this day."),
  ).toBeOnTheScreen();
  await userEvent.press(previousDay());

  expect(await card("16:10, Unfinished meal")).toBeOnTheScreen();
});

test.each([
  [null, "13:05, Unfinished meal"],
  ["lunchtime" as const, "Lunchtime, Unfinished meal"],
])(
  "an unfinished replacement sits at the time of the meal it replaces (%s)",
  async (partOfDay, name) => {
    jest.mocked(getUnfinishedMeal).mockResolvedValue({
      startedAt: "2026-11-27T14:10:00+00:00",
      timezone: "Europe/Athens",
      pinnedDay: "2026-11-26",
      replaced: { eatenAt: "2026-11-26T11:05:00+00:00", partOfDay },
    });
    await renderMealRoom("/meal-room?day=2026-11-26");

    expect(await card(name)).toBeOnTheScreen();
  },
);

test("tapping a card opens its Meal details view, which goes back to the day", async () => {
  mealsByDay = { "2026-11-26": [{ ...breakfast, day: "2026-11-26" }] };
  const logged: LoggedMeal = {
    id: "breakfast",
    startDay: "2026-11-27",
    day: "2026-11-26",
    timezone: "Europe/Athens",
    time: "08:30",
    partOfDay: null,
    place: null,
    company: null,
    isRemoved: false,
    name: "Breakfast",
    items: [
      {
        key: "toast",
        parentKey: null,
        name: "Toast",
        unit: "slice",
        label: "2 slices of toast",
        quantity: 2,
        portion: null,
        nutrition: { kcal: 80, proteinG: 3, carbsG: 15, fatG: 1 },
      },
    ],
    context: [],
    questions: [],
    replies: [],
    guessChoices: [],
    comment: "Good job on logging your meal!",
  };
  jest.mocked(getLoggedMeal).mockResolvedValue(logged);
  await renderMealRoom("/meal-room?day=2026-11-26");

  await userEvent.press(await card(breakfastCard));

  expect(await screen.findByText("2 slices of toast")).toBeOnTheScreen();
  expect(screen.getByText("Good job on logging your meal!")).toBeOnTheScreen();
  expect(getLoggedMeal).toHaveBeenCalledWith("breakfast");

  await testRouter.back();
  expect(await screen.findByText("Yesterday")).toBeOnTheScreen();
});

test("the Meal details view says so when the meal can't load", async () => {
  jest
    .mocked(getLoggedMeal)
    .mockRejectedValue(new Error("Network request failed"));
  await renderMealRoom("/meal-details?id=breakfast");

  expect(await screen.findByText("Couldn't load this meal.")).toBeOnTheScreen();
});

test("'Log a meal' opens the Meal Logger, and the new meal shows on return", async () => {
  await renderMealRoom();
  await screen.findByText("No meals logged for this day.");

  await userEvent.press(screen.getByRole("button", { name: "Log a meal" }));
  expect(await screen.findByText("The Meal Logger")).toBeOnTheScreen();
  mealsByDay = { "2026-11-27": [breakfast] };
  await testRouter.back();

  expect(await card(breakfastCard)).toBeOnTheScreen();
});

test("'Log a meal' opens the Meal Logger for the day on screen, back to the 6th before today", async () => {
  const router = await renderMealRoom("/meal-room?day=2026-11-21");

  await press("Log a meal");

  expect(await screen.findByText("The Meal Logger")).toBeOnTheScreen();
  expect(router.getPathnameWithParams()).toBe("/meal-logger?day=2026-11-21");
});

test("'Log a meal' checks the week again at the tap", async () => {
  const router = await renderMealRoom("/meal-room?day=2026-11-21");
  await screen.findByRole("button", { name: "Log a meal" });

  // Midnight has just passed, before the screen noticed.
  jest.setSystemTime(new Date(2026, 10, 28, 0, 0, 10));
  await press("Log a meal");

  expect(
    await screen.findByText(
      "A meal can't be logged for Saturday, November 21: only today and the 6 days before can change.",
    ),
  ).toBeOnTheScreen();
  expect(router.getPathnameWithParams()).toBe("/meal-room?day=2026-11-21");
  await press("OK");
  expect(screen.queryByRole("button", { name: "Log a meal" })).toBeNull();
});

test("older days have no 'Log a meal'; the comment's placeholder shows every day", async () => {
  await renderMealRoom("/meal-room?day=2026-11-20");

  expect(
    await screen.findByText(
      "Your dietitian's take on your whole day will appear here.",
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Log a meal" })).toBeNull();
});

test("the pill shows the day's bodyweight and opens the Weight Room on that day", async () => {
  jest
    .mocked(listBodyweights)
    .mockResolvedValue([{ day: "2026-11-26", weightKg: 81.6 }]);
  const router = await renderMealRoom();

  expect(
    await screen.findByRole("button", { name: "No weight" }),
  ).toBeOnTheScreen();
  await userEvent.press(previousDay());
  await userEvent.press(await screen.findByRole("button", { name: "81.6 kg" }));

  expect(await screen.findByText("The Weight Room")).toBeOnTheScreen();
  expect(router.getPathnameWithParams()).toBe("/weight-room?day=2026-11-26");
});

describe("completed days", () => {
  const green = { backgroundColor: "#e3f6e9" };
  const white = { backgroundColor: "#ffffff" };

  test("a tap on the bar marks the day, after a confirmation with its numbers", async () => {
    mealsByDay = { "2026-11-27": [breakfast, dinner] };
    await renderMealRoom();

    await userEvent.press(await markBar());
    expect(screen.getByText("Mark Friday completed?")).toBeOnTheScreen();
    expect(
      screen.getByText("November 27\n2 meals · ≈ 1,189 kcal"),
    ).toBeOnTheScreen();
    expect(markDay).not.toHaveBeenCalled();

    await press("Mark completed");
    expect(await screen.findByText("Friday is completed")).toBeOnTheScreen();
    expect(markDay).toHaveBeenCalledTimes(1);
    expect(jest.mocked(markDay).mock.calls[0][0]).toMatchObject({
      day: "2026-11-27",
      completed: true,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });

    await press("OK");
    expect(screen.queryByText("Friday is completed")).toBeNull();
    expect(await completedBar()).toBeOnTheScreen();
    expect(screen.getByTestId("day")).toHaveStyle(green);
  });

  test("one meal is a meal, not meals", async () => {
    mealsByDay = { "2026-11-27": [breakfast] };
    await renderMealRoom();

    await userEvent.press(await markBar());

    expect(
      screen.getByText("November 27\n1 meal · ≈ 189 kcal"),
    ).toBeOnTheScreen();
  });

  test("a day with no meals is confirmed as a fasting day", async () => {
    await renderMealRoom("/meal-room?day=2026-11-26");

    await userEvent.press(await markBar());
    expect(screen.getByText("Fasting day")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "November 26\nNo meals are logged.\nMark it completed anyway?",
      ),
    ).toBeOnTheScreen();

    await press("Mark completed");
    expect(await screen.findByText("Thursday is completed")).toBeOnTheScreen();
    expect(completedDays).toEqual(["2026-11-26"]);
    expect(screen.getByTestId("day")).toHaveStyle(green);
  });

  test("a tap on a completed day's bar unmarks it, after a confirmation", async () => {
    completedDays = ["2026-11-27"];
    await renderMealRoom();

    await userEvent.press(await completedBar());
    expect(screen.getByText("Unmark Friday?")).toBeOnTheScreen();
    expect(markDay).not.toHaveBeenCalled();

    await press("Unmark");
    expect(await markBar()).toBeOnTheScreen();
    expect(jest.mocked(markDay).mock.calls[0][0]).toMatchObject({
      day: "2026-11-27",
      completed: false,
    });
    expect(screen.getByTestId("day")).toHaveStyle(white);
  });

  test.each([
    ["marking", [], markBar],
    ["unmarking", ["2026-11-27"], completedBar],
  ])("Cancel leaves the day as it was when %s", async (_, days, bar) => {
    completedDays = days;
    await renderMealRoom();

    await userEvent.press(await bar());
    await press("Cancel");

    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(await bar()).toBeOnTheScreen();
    expect(markDay).not.toHaveBeenCalled();
  });

  test("the 6th day before today can be marked", async () => {
    await renderMealRoom("/meal-room?day=2026-11-21");

    expect(await markBar()).toBeEnabled();
  });

  test("older days show their totals and state, read-only", async () => {
    mealsByDay = { "2026-11-20": [{ ...breakfast, day: "2026-11-20" }] };
    completedDays = ["2026-11-19"];
    await renderMealRoom("/meal-room?day=2026-11-20");

    const bar = await card(/^Day not completed/);
    expect(bar).toHaveTextContent("≈ 189 kcalP:6 C:30 F:5");
    expect(bar).toBeDisabled();

    await userEvent.press(previousDay());
    expect(await completedBar()).toBeDisabled();
    expect(screen.getByTestId("day")).toHaveStyle(green);
  });

  test("a mark that can't be saved says so, and tries again as the same mark", async () => {
    jest.mocked(markDay).mockRejectedValueOnce(new Error("No network"));
    mealsByDay = { "2026-11-27": [breakfast] };
    await renderMealRoom();

    await userEvent.press(await markBar());
    await press("Mark completed");
    expect(await screen.findByText("Couldn't save")).toBeOnTheScreen();
    expect(
      screen.getByText("Check your internet connection and try again."),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("day")).toHaveStyle(white);

    await press("Try again");
    expect(await screen.findByText("Friday is completed")).toBeOnTheScreen();
    const [first, second] = jest.mocked(markDay).mock.calls;
    expect(second[0]).toEqual(first[0]);
  });

  test("the bar shows it's busy while a mark is being saved", async () => {
    let finishSaving = () => {};
    jest.mocked(markDay).mockReturnValueOnce(
      new Promise((resolve) => {
        finishSaving = resolve;
      }),
    );
    await renderMealRoom();
    expect(await markBar()).not.toBeBusy();

    await userEvent.press(await markBar());
    await press("Mark completed");
    expect(await markBar()).toBeBusy();
    expect(screen.getByTestId("busy")).toBeOnTheScreen();

    await act(async () => finishSaving());
    await screen.findByText("Friday is completed");
    expect(await markBar()).not.toBeBusy();
  });

  test("a mark that can't be saved says so at once, without waiting to read the day again", async () => {
    await renderMealRoom();

    await userEvent.press(await markBar());
    jest.mocked(markDay).mockRejectedValueOnce(new Error("No network"));
    // Offline, supabase-js retries a read for seconds before it gives up.
    jest.mocked(listCompletedDays).mockReturnValue(new Promise(() => {}));
    await press("Mark completed");

    expect(await screen.findByText("Couldn't save")).toBeOnTheScreen();
  });

  test("a mark that was saved though its reply was lost shows all the same", async () => {
    jest.mocked(markDay).mockImplementationOnce(async ({ day }) => {
      completedDays = [day];
      throw new Error("No network");
    });
    await renderMealRoom();

    await userEvent.press(await markBar());
    await press("Mark completed");
    await screen.findByText("Couldn't save");
    await press("Cancel");

    expect(await completedBar()).toBeOnTheScreen();
  });

  test("says so when the day can't be read again after a mark", async () => {
    await renderMealRoom();

    await userEvent.press(await markBar());
    jest.mocked(listCompletedDays).mockRejectedValue(new Error("No network"));
    await press("Mark completed");

    expect(
      await screen.findByText("Couldn't load if this day is completed."),
    ).toBeOnTheScreen();
  });

  test("back from the Meal Logger, the day can't be marked until its meals are read again", async () => {
    await renderMealRoom();
    await markBar();
    await press("Log a meal");
    await screen.findByText("The Meal Logger");

    let finishReading: (meals: DayMeal[]) => void = () => {};
    jest.mocked(listMeals).mockReturnValueOnce(
      new Promise((resolve) => {
        finishReading = resolve;
      }),
    );
    await testRouter.back();
    expect(await markBar()).toBeDisabled();

    await act(async () => finishReading([breakfast]));
    await userEvent.press(await card(/^Mark day completed, ≈ 189 kcal/));
    expect(
      screen.getByText("November 27\n1 meal · ≈ 189 kcal"),
    ).toBeOnTheScreen();
  });

  test("a meal logged into a completed day shows it unmarked on return", async () => {
    completedDays = ["2026-11-27"];
    await renderMealRoom();
    await completedBar();

    await press("Log a meal");
    await screen.findByText("The Meal Logger");
    // As Done does.
    mealsByDay = { "2026-11-27": [breakfast] };
    completedDays = [];
    await testRouter.back();

    expect(await markBar()).toBeOnTheScreen();
    expect(screen.getByTestId("day")).toHaveStyle(white);
  });

  test("the day can't be marked while its state isn't known", async () => {
    jest.mocked(listCompletedDays).mockRejectedValue(new Error("No network"));
    mealsByDay = { "2026-11-27": [breakfast] };
    await renderMealRoom();

    expect(
      await screen.findByText("Couldn't load if this day is completed."),
    ).toBeOnTheScreen();
    const bar = screen.getByRole("button", { name: /^≈ 189 kcal/ });
    expect(bar).toHaveTextContent(/^≈ 189 kcalP:6 C:30 F:5/);
    expect(bar).toBeDisabled();
  });
});
