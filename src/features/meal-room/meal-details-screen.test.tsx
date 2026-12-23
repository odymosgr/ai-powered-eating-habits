import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { renderRouter, testRouter } from "expo-router/testing-library";
import { Text } from "react-native";

import { signUpDay } from "@/lib/auth";
import { listBodyweights } from "@/lib/data/bodyweight";
import { getLoggedMeal, type LoggedMeal } from "@/lib/data/meal-log";
import {
  getUnfinishedMeal,
  listCompletedDays,
  listMeals,
  removeMeal,
} from "@/lib/data/meal-room";

import { MealDetailsScreen } from "./meal-details-screen";
import { MealRoomScreen } from "./meal-room-screen";

// Factories, so Jest never loads the real modules: they need Supabase's keys.
jest.mock("@/lib/data/meal-room", () => ({
  listMeals: jest.fn(),
  listCompletedDays: jest.fn(),
  markDay: jest.fn(),
  getUnfinishedMeal: jest.fn(),
  removeMeal: jest.fn(),
}));
jest.mock("@/lib/data/meal-log", () => ({ getLoggedMeal: jest.fn() }));
jest.mock("@/lib/data/bodyweight", () => ({ listBodyweights: jest.fn() }));
jest.mock("@/lib/auth", () => ({ signUpDay: jest.fn() }));

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

// What the database holds: one meal, Thursday's lunch.
let lunch: LoggedMeal;
let completedDays: string[];

// Today is Friday 27 November 2026.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 10, 27, 21, 0) });
  lunch = {
    id: "lunch",
    startDay: "2026-11-26",
    day: "2026-11-26",
    timezone,
    time: "13:00",
    partOfDay: null,
    place: "At work",
    company: "With colleagues",
    isRemoved: false,
    name: "Lunch",
    items: [
      {
        key: "carbonara",
        parentKey: null,
        name: "Carbonara",
        unit: "plate",
        label: "A plate of carbonara",
        quantity: 1,
        portion: "normal",
        nutrition: { kcal: 600, proteinG: 20, carbsG: 90, fatG: 15 },
      },
    ],
    context: [],
    questions: [],
    replies: [],
    guessChoices: [],
    comment: "Good job on logging your meal!",
  };
  completedDays = [];
  jest.mocked(getLoggedMeal).mockImplementation(async () => lunch);
  jest.mocked(listMeals).mockImplementation(async (from, to) =>
    !lunch.isRemoved && lunch.day >= from && lunch.day <= to
      ? [
          {
            id: lunch.id,
            day: lunch.day,
            minute: 13 * 60,
            partOfDay: null,
            name: lunch.name,
            mainItems: ["Carbonara"],
            items: lunch.items,
          },
        ]
      : [],
  );
  jest
    .mocked(listCompletedDays)
    .mockImplementation(async (from, to) =>
      completedDays.filter((day) => day >= from && day <= to),
    );
  // As the database does.
  jest.mocked(removeMeal).mockImplementation(async () => {
    lunch = { ...lunch, isRemoved: true };
    completedDays = completedDays.filter((day) => day !== lunch.day);
  });
  jest.mocked(getUnfinishedMeal).mockResolvedValue(null);
  jest.mocked(listBodyweights).mockResolvedValue([]);
  jest.mocked(signUpDay).mockResolvedValue("2026-11-18");
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

const press = async (name: string | RegExp) =>
  userEvent.press(await screen.findByRole("button", { name }));
const removeButton = () => screen.findByRole("button", { name: "Remove" });
// The confirmation's own Remove; the screen's is under it.
const confirmRemove = async () => {
  await screen.findByText("Remove Lunch?");
  const buttons = screen.getAllByRole("button", { name: "Remove" });
  await userEvent.press(buttons[buttons.length - 1]);
};

function MealLogger() {
  const { day, replace } = useLocalSearchParams();
  return <Text>{`Logging for ${day}, replacing ${replace}`}</Text>;
}

// Opens the lunch from its day in the Meal Room.
async function openLunch() {
  // With gcTime Infinity, TanStack schedules no cleanup timer to outlive the test.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  await renderRouter(
    {
      _layout: () => (
        <QueryClientProvider client={queryClient}>
          <Stack />
        </QueryClientProvider>
      ),
      "meal-room": MealRoomScreen,
      "meal-details": MealDetailsScreen,
      "meal-logger": MealLogger,
    },
    { initialUrl: `/meal-room?day=${lunch.day}` },
  );
  await press(/^13:00, Lunch/);
  await screen.findByText("A plate of carbonara");
}

test("Replace explains itself, then logs the meal again", async () => {
  await openLunch();

  await press("Replace");

  expect(screen.getByText("Replace Lunch?")).toBeOnTheScreen();
  expect(
    screen.getByText(
      "You log it again, for the same time and place:\n“Replacing Lunch, eaten Thursday, November 26 · 13:00 · at work · with colleagues”\n\nThe old one goes once the new one is done.",
    ),
  ).toBeOnTheScreen();

  await press("Log it again");

  expect(
    await screen.findByText("Logging for 2026-11-26, replacing lunch"),
  ).toBeOnTheScreen();
  expect(removeMeal).not.toHaveBeenCalled();
  // Back to the day: the meal's details would be a removed meal's once Done.
  await testRouter.back();
  expect(
    await screen.findByRole("button", { name: /^13:00, Lunch/ }),
  ).toBeOnTheScreen();
});

test("Replace checks the week again at the tap", async () => {
  lunch = { ...lunch, day: "2026-11-21" };
  await openLunch();
  await press("Replace");

  // Midnight passes with the dialog open.
  jest.setSystemTime(new Date(2026, 10, 28, 0, 0, 10));
  await press("Log it again");

  expect(
    await screen.findByText(
      "Lunch, eaten Saturday, November 21, can't be changed: only today and the 6 days before can.",
    ),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/^Logging for/)).toBeNull();
  await press("OK");
  expect(
    screen.getByText("Older than a week, so it can't change."),
  ).toBeOnTheScreen();
});

test("Remove checks the week again at the tap", async () => {
  lunch = { ...lunch, day: "2026-11-21" };
  await openLunch();
  await userEvent.press(await removeButton());

  // Midnight passes with the dialog open.
  jest.setSystemTime(new Date(2026, 10, 28, 0, 0, 10));
  await confirmRemove();

  expect(
    await screen.findByText(
      "Lunch, eaten Saturday, November 21, can't be changed: only today and the 6 days before can.",
    ),
  ).toBeOnTheScreen();
  expect(removeMeal).not.toHaveBeenCalled();
});

test("Cancel replaces nothing", async () => {
  await openLunch();

  await press("Replace");
  await press("Cancel");

  expect(screen.queryByText("Replace Lunch?")).toBeNull();
  expect(screen.getByText("A plate of carbonara")).toBeOnTheScreen();
});

test("Remove asks first, with the meal's day and date", async () => {
  await openLunch();

  await userEvent.press(await removeButton());

  expect(screen.getByText("Remove Lunch?")).toBeOnTheScreen();
  expect(
    screen.getByText(
      "Thursday, November 26\nIt leaves the day and every total.",
    ),
  ).toBeOnTheScreen();
  expect(removeMeal).not.toHaveBeenCalled();
});

test("Cancel keeps the meal", async () => {
  await openLunch();

  await userEvent.press(await removeButton());
  await press("Cancel");

  expect(screen.queryByText("Remove Lunch?")).toBeNull();
  expect(screen.getByText("A plate of carbonara")).toBeOnTheScreen();
  expect(removeMeal).not.toHaveBeenCalled();
});

test("a removed meal gets a notice, then its day shows without it", async () => {
  await openLunch();

  await userEvent.press(await removeButton());
  await confirmRemove();

  expect(await screen.findByText("Lunch removed")).toBeOnTheScreen();
  expect(screen.queryByText(/no longer completed/)).toBeNull();
  expect(removeMeal).toHaveBeenCalledTimes(1);
  expect(jest.mocked(removeMeal).mock.calls[0][0]).toEqual({
    id: expect.any(String),
    mealEventId: "lunch",
  });

  await press("OK");
  expect(
    await screen.findByText("No meals logged for this day."),
  ).toBeOnTheScreen();
  expect(screen.getByText("≈ 0 kcal")).toBeOnTheScreen();
});

test("the notice says so when the day is no longer completed", async () => {
  completedDays = ["2026-11-26"];
  await openLunch();

  await userEvent.press(await removeButton());
  await confirmRemove();

  expect(await screen.findByText("Lunch removed")).toBeOnTheScreen();
  expect(
    screen.getByText(
      "Thursday is no longer completed.\nMark it again once it's fully logged.",
    ),
  ).toBeOnTheScreen();

  await press("OK");
  expect(
    await screen.findByRole("button", { name: /^Mark day completed/ }),
  ).toBeOnTheScreen();
});

test("the notice covers a completed day when the completed days couldn't be read", async () => {
  jest.mocked(listCompletedDays).mockRejectedValue(new Error("No network"));
  await openLunch();
  await waitFor(async () => expect(await removeButton()).toBeEnabled());

  await userEvent.press(await removeButton());
  await confirmRemove();

  expect(await screen.findByText("Lunch removed")).toBeOnTheScreen();
  expect(
    screen.getByText(
      "If Thursday was completed, it no longer is.\nMark it again once it's fully logged.",
    ),
  ).toBeOnTheScreen();
});

test("a removal that can't be saved says so, and tries again as the same removal", async () => {
  jest.mocked(removeMeal).mockRejectedValueOnce(new Error("No network"));
  await openLunch();

  await userEvent.press(await removeButton());
  await confirmRemove();
  expect(await screen.findByText("Couldn't save")).toBeOnTheScreen();
  expect(screen.getByText("A plate of carbonara")).toBeOnTheScreen();

  await press("Try again");
  expect(await screen.findByText("Lunch removed")).toBeOnTheScreen();
  const [first, second] = jest.mocked(removeMeal).mock.calls;
  expect(second[0]).toEqual(first[0]);
});

test("Remove can't be pressed again while the removal is being saved", async () => {
  let finishSaving = () => {};
  jest.mocked(removeMeal).mockReturnValueOnce(
    new Promise((resolve) => {
      finishSaving = resolve;
    }),
  );
  await openLunch();

  await userEvent.press(await removeButton());
  await confirmRemove();
  expect(await removeButton()).toBeDisabled();
  expect(await removeButton()).toBeBusy();

  await act(async () => finishSaving());
  expect(await screen.findByText("Lunch removed")).toBeOnTheScreen();
});

test("a meal of the 6th day before today can be removed", async () => {
  lunch = { ...lunch, day: "2026-11-21" };
  await openLunch();

  expect(await removeButton()).toBeOnTheScreen();
  expect(screen.queryByText(/Older than a week/)).toBeNull();
});

test("an older meal is read-only", async () => {
  lunch = { ...lunch, day: "2026-11-20" };
  await openLunch();

  expect(
    screen.getByText("Older than a week, so it can't change."),
  ).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Replace" })).toBeNull();
});

test("the week is the one in the meal's own timezone", async () => {
  // Still Friday the 27th on the phone, already Saturday in Kiritimati.
  jest.setSystemTime(new Date("2026-11-27T12:00:00Z"));
  lunch = { ...lunch, day: "2026-11-21", timezone: "Pacific/Kiritimati" };
  await openLunch();

  expect(
    screen.getByText("Older than a week, so it can't change."),
  ).toBeOnTheScreen();
});

test("a meal removed since its card was shown says so, without its details", async () => {
  await openLunch();
  await testRouter.back();
  await screen.findByRole("button", { name: /^13:00, Lunch/ });

  // Removed on another phone.
  lunch = { ...lunch, isRemoved: true };
  await press(/^13:00, Lunch/);

  expect(await screen.findByText("This meal was removed.")).toBeOnTheScreen();
  expect(screen.queryByText("A plate of carbonara")).toBeNull();
  expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
});
