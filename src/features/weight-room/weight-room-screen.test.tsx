import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderRouter } from "expo-router/testing-library";
import {
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";

import { signUpDay } from "@/lib/auth";
import {
  type Bodyweight,
  listBodyweights,
  saveBodyweightEntryAttempt,
} from "@/lib/data/bodyweight";

import { WeightRoomScreen } from "./weight-room-screen";

// Factories, so Jest never loads the real modules: they need Supabase's keys.
jest.mock("@/lib/data/bodyweight", () => ({
  listBodyweights: jest.fn(),
  saveBodyweightEntryAttempt: jest.fn(),
}));
jest.mock("@/lib/auth", () => ({ signUpDay: jest.fn() }));

// Today is Friday 27 November 2026. advanceTimers lets TanStack's timers run.
// Signed up on Tuesday 1 September 2026 unless a test says otherwise.
beforeEach(() => {
  jest.useFakeTimers({
    now: new Date(2026, 10, 27, 8, 0),
    advanceTimers: true,
  });
  jest.mocked(signUpDay).mockResolvedValue("2026-09-01");
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

async function renderScreen(initialUrl = "/weight-room") {
  // With gcTime Infinity, TanStack schedules no cleanup timer to outlive the test.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderRouter(
    {
      "weight-room": () => (
        <QueryClientProvider client={queryClient}>
          <WeightRoomScreen />
        </QueryClientProvider>
      ),
    },
    { initialUrl },
  );
}

const logButton = () => screen.findByRole("button", { name: "Log today's BW" });
const field = () => screen.getByPlaceholderText("Weight in kg");
const saveButton = () => screen.getByRole("button", { name: "Save" });
const dayButton = (name: string | RegExp) =>
  screen.findByRole("button", { name });
const axisLabels = async () =>
  within(await screen.findByTestId("axis"))
    .getAllByText(/kg$/)
    .map((label) => label.props.children);
const openTrendHelp = (name: string) =>
  userEvent.press(screen.getByRole("button", { name: `About the ${name}` }));
const closeButton = () => screen.getByRole("button", { name: "Close" });
const recentDefinition =
  "The change of avg. bodyweight between the last and second-to-last 3 days";
const weeklyDefinition = "The change of avg. bodyweight between weeks";
const savedAttempts = () =>
  jest.mocked(saveBodyweightEntryAttempt).mock.calls.map(([a]) => a);

async function logWeight(text: string) {
  await userEvent.press(await logButton());
  await userEvent.clear(field());
  await userEvent.type(field(), text);
  await userEvent.press(saveButton());
}

function bodyweight(day: string, weightKg: number): Bodyweight {
  return { day, weightKg };
}

test("shows today's bodyweight", async () => {
  jest
    .mocked(listBodyweights)
    .mockResolvedValue([
      bodyweight("2026-11-26", 81),
      bodyweight("2026-11-27", 80.5),
    ]);
  await renderScreen();

  expect(await dayButton("Friday, November 27, 80.5 kg")).toBeOnTheScreen();
});

test.each([
  ["2026-11-15", "Monday, November 9, 82 kg", "a Sunday, its week's last day"],
  ["2026-11-09", "Monday, November 9, 82 kg", "a Monday, its week's first day"],
  ["2027-01-01", "Friday, November 27, 80.5 kg", "a day ahead"],
  ["nonsense", "Friday, November 27, 80.5 kg", "something that isn't a day"],
])("opened with the day %s, shows %s (%s)", async (day, shown) => {
  jest
    .mocked(listBodyweights)
    .mockResolvedValue([
      bodyweight("2026-11-09", 82),
      bodyweight("2026-11-27", 80.5),
    ]);
  await renderScreen(`/weight-room?day=${day}`);

  // By label: a day over a week old isn't a button.
  expect(await screen.findByLabelText(shown)).toBeOnTheScreen();
});

test("says so when the bodyweights can't load", async () => {
  jest
    .mocked(listBodyweights)
    .mockRejectedValue(new Error("Network request failed"));
  await renderScreen();

  expect(
    await screen.findByText("Couldn't load your bodyweights."),
  ).toBeOnTheScreen();
});

test("'Log today's BW' opens the sheet on today, holding today's bodyweight", async () => {
  jest
    .mocked(listBodyweights)
    .mockResolvedValue([bodyweight("2026-11-27", 80.5)]);
  await renderScreen();

  await userEvent.press(await logButton());

  expect(screen.getByText("Friday, November 27")).toBeOnTheScreen();
  expect(field()).toHaveDisplayValue("80.5");
});

test.each(["80,5", "80.5"])(
  "saving %s adds a confirmed attempt for today, then shows it",
  async (text) => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValueOnce([])
      .mockResolvedValue([bodyweight("2026-11-27", 80.5)]);
    jest.mocked(saveBodyweightEntryAttempt).mockResolvedValue(undefined);
    await renderScreen();

    await logWeight(text);

    expect(await dayButton("Friday, November 27, 80.5 kg")).toBeOnTheScreen();
    expect(screen.queryByPlaceholderText("Weight in kg")).toBeNull();
    expect(savedAttempts()).toEqual([
      {
        id: expect.any(String),
        day: "2026-11-27",
        weightKg: 80.5,
        confirmed: true,
        timezone: expect.any(String),
      },
    ]);
  },
);

test("says so when the save fails", async () => {
  jest.mocked(listBodyweights).mockResolvedValue([]);
  jest
    .mocked(saveBodyweightEntryAttempt)
    .mockRejectedValue(new Error("violates check constraint"));
  await renderScreen();

  await logWeight("5000");

  expect(
    await screen.findByText("Couldn't save your bodyweight."),
  ).toBeOnTheScreen();
});

test("retries a failed save with the same ID, and gives the next save a new one", async () => {
  jest.mocked(listBodyweights).mockResolvedValue([]);
  jest
    .mocked(saveBodyweightEntryAttempt)
    .mockRejectedValueOnce(new Error("Network request failed"))
    .mockResolvedValue(undefined);
  await renderScreen();

  await logWeight("80.5");
  await screen.findByText("Couldn't save your bodyweight.");
  await userEvent.press(saveButton());
  await waitFor(() =>
    expect(screen.queryByPlaceholderText("Weight in kg")).toBeNull(),
  );
  await logWeight("80.5");
  await waitFor(() =>
    expect(screen.queryByPlaceholderText("Weight in kg")).toBeNull(),
  );

  const [first, retry, next] = savedAttempts();
  expect(retry.id).toBe(first.id);
  expect(next.id).not.toBe(first.id);
});

describe("confirmation pop-ups", () => {
  const yesButton = () => screen.getByRole("button", { name: "Yes" });
  const noButton = () => screen.getByRole("button", { name: "No" });
  const sheetClosed = () =>
    waitFor(() =>
      expect(screen.queryByPlaceholderText("Weight in kg")).toBeNull(),
    );

  beforeEach(() =>
    jest.mocked(saveBodyweightEntryAttempt).mockResolvedValue(undefined),
  );

  test("replacing a different weight asks first; Yes saves a confirmed attempt", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([bodyweight("2026-11-27", 80.5)]);
    await renderScreen();

    await logWeight("81");

    expect(screen.getByText("Replace 80.5 kg with 81 kg?")).toBeOnTheScreen();
    expect(savedAttempts()).toEqual([]);
    await userEvent.press(yesButton());
    await sheetClosed();
    expect(savedAttempts()).toEqual([
      expect.objectContaining({
        day: "2026-11-27",
        weightKg: 81,
        confirmed: true,
      }),
    ]);
  });

  test("No saves a declined attempt, keeps the day's bodyweight and returns to the sheet", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([bodyweight("2026-11-27", 80.5)]);
    await renderScreen();

    await logWeight("81");
    await userEvent.press(noButton());

    expect(await screen.findByDisplayValue("81")).toBeOnTheScreen();
    expect(screen.queryByText("Replace 80.5 kg with 81 kg?")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Friday, November 27, 80.5 kg" }),
    ).toBeOnTheScreen();
    expect(savedAttempts()).toEqual([
      expect.objectContaining({
        day: "2026-11-27",
        weightKg: 81,
        confirmed: false,
      }),
    ]);
  });

  test("saving the weight the day already has asks nothing and saves a confirmed attempt", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-20", 70),
        bodyweight("2026-11-27", 80.5),
      ]);
    await renderScreen();

    await userEvent.press(await logButton());
    await userEvent.press(saveButton());

    await sheetClosed();
    expect(savedAttempts()).toEqual([
      expect.objectContaining({ weightKg: 80.5, confirmed: true }),
    ]);
  });

  test("Clear shows only when the day has a bodyweight", async () => {
    jest.mocked(listBodyweights).mockResolvedValue([]);
    await renderScreen();

    await userEvent.press(await logButton());

    expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
  });

  test.each([
    [true, "no bodyweight"],
    [false, "80.5 kg"],
  ])(
    "Clear asks first; answering confirmed = %s saves an empty attempt, and the day shows %s",
    async (confirmed, shown) => {
      const before = [bodyweight("2026-11-27", 80.5)];
      jest
        .mocked(listBodyweights)
        .mockResolvedValueOnce(before)
        .mockResolvedValue(confirmed ? [] : before);
      await renderScreen();

      await userEvent.press(await logButton());
      await userEvent.press(screen.getByRole("button", { name: "Clear" }));
      expect(screen.getByText("Clear 80.5 kg?")).toBeOnTheScreen();
      await userEvent.press(confirmed ? yesButton() : noButton());

      expect(
        await dayButton(`Friday, November 27, ${shown}`),
      ).toBeOnTheScreen();
      expect(savedAttempts()).toEqual([
        expect.objectContaining({
          day: "2026-11-27",
          weightKg: null,
          confirmed,
        }),
      ]);
    },
  );

  test("a weight more than 5% from the latest bodyweight of the 7 days before asks 'Are you sure?'", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-19", 100),
        bodyweight("2026-11-24", 72),
        bodyweight("2026-11-25", 80),
      ]);
    await renderScreen();

    await logWeight("84.5");

    expect(
      screen.getByText("Are you sure? 84.5 kg is more than 5% from 80 kg."),
    ).toBeOnTheScreen();
    await userEvent.press(yesButton());
    await sheetClosed();
    expect(savedAttempts()).toEqual([
      expect.objectContaining({ weightKg: 84.5, confirmed: true }),
    ]);
  });

  test.each(["84", "76"])(
    "%s kg, within 5% of the latest bodyweight, asks nothing",
    async (text) => {
      jest
        .mocked(listBodyweights)
        .mockResolvedValue([bodyweight("2026-11-25", 80)]);
      await renderScreen();

      await logWeight(text);

      await sheetClosed();
      expect(savedAttempts()).toEqual([
        expect.objectContaining({ confirmed: true }),
      ]);
    },
  );

  test("bodyweights more than 7 days before don't count for 'Are you sure?'", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([bodyweight("2026-11-19", 80)]);
    await renderScreen();

    await logWeight("90");

    await sheetClosed();
    expect(savedAttempts()).toHaveLength(1);
  });

  test("when several reasons apply, one pop-up names them all", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-26", 80),
        bodyweight("2026-11-27", 80.5),
      ]);
    await renderScreen();

    await logWeight("8.05");

    expect(screen.getByText("Replace 80.5 kg with 8.05 kg?")).toBeOnTheScreen();
    expect(
      screen.getByText("Are you sure? 8.05 kg is more than 5% from 80 kg."),
    ).toBeOnTheScreen();
    expect(screen.getAllByRole("button", { name: "Yes" })).toHaveLength(1);
  });
});

describe("week chart", () => {
  test("shows a bar per day of the current week, '?' for a missing day, and only the letter and date for days ahead", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-22", 70),
        bodyweight("2026-11-23", 80),
        bodyweight("2026-11-25", 81.5),
        bodyweight("2026-11-27", 82),
      ]);
    await renderScreen();

    const monday = await dayButton("Monday, November 23, 80 kg");
    expect(within(monday).getByText("80")).toBeOnTheScreen();
    expect(within(monday).getByText("M · 23")).toBeOnTheScreen();
    const tuesday = await dayButton("Tuesday, November 24, no bodyweight");
    expect(within(tuesday).getByText("?")).toBeOnTheScreen();
    expect(
      await dayButton("Wednesday, November 25, 81.5 kg"),
    ).toBeOnTheScreen();
    expect(
      await dayButton("Thursday, November 26, no bodyweight"),
    ).toBeOnTheScreen();
    expect(await dayButton("Friday, November 27, 82 kg")).toBeOnTheScreen();
    expect(screen.queryByText("70")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /Saturday|Sunday/ }),
    ).toBeNull();
    expect(screen.getByText("S · 28")).toBeOnTheScreen();
    expect(screen.getByText("S · 29")).toBeOnTheScreen();
  });

  test("editable days have a thick black label; days ahead a thinner gray one", async () => {
    jest.mocked(listBodyweights).mockResolvedValue([]);
    await renderScreen();

    const friday = await dayButton("Friday, November 27, no bodyweight");
    expect(within(friday).getByText("F · 27")).toHaveStyle({
      fontWeight: "700",
      color: "#111111",
    });
    for (const letter of screen.getAllByText(/^S · /)) {
      expect(letter).toHaveStyle({ fontWeight: "400", color: "#9e9e9e" });
    }
  });

  test("tapping a past day opens the sheet on that day, and the attempt names it", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([bodyweight("2026-11-24", 80)]);
    jest.mocked(saveBodyweightEntryAttempt).mockResolvedValue(undefined);
    await renderScreen();

    await userEvent.press(await dayButton("Tuesday, November 24, 80 kg"));
    expect(screen.getByText("Tuesday, November 24")).toBeOnTheScreen();
    expect(field()).toHaveDisplayValue("80");
    await userEvent.clear(field());
    await userEvent.type(field(), "80");
    await userEvent.press(saveButton());

    await waitFor(() =>
      expect(savedAttempts()).toEqual([
        expect.objectContaining({ day: "2026-11-24", weightKg: 80 }),
      ]),
    );
  });

  test("tapping a missing day opens the sheet on that day, empty", async () => {
    jest.mocked(listBodyweights).mockResolvedValue([]);
    await renderScreen();

    await userEvent.press(
      await dayButton("Monday, November 23, no bodyweight"),
    );

    expect(screen.getByText("Monday, November 23")).toBeOnTheScreen();
    expect(field()).toHaveDisplayValue("");
  });

  test("tapping a day ahead does nothing", async () => {
    jest.mocked(listBodyweights).mockResolvedValue([]);
    await renderScreen();

    await userEvent.press(await screen.findByText("S · 28"));

    expect(screen.queryByPlaceholderText("Weight in kg")).toBeNull();
  });

  test("the weight window is 5 kg with whole-kg ends, centred on the week's average; bars rise from a 10% base at its bottom", async () => {
    // Average 81.17 kg: 78.67 to 83.67, rounded to 79 to 84.
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-23", 80),
        bodyweight("2026-11-25", 81.5),
        bodyweight("2026-11-27", 82),
      ]);
    await renderScreen();

    expect(await axisLabels()).toEqual(["84 kg", "79 kg"]);
    const monday = await dayButton("Monday, November 23, 80 kg");
    // 10% + 90% × (80 − 79) / 5.
    expect(within(monday).getByTestId("bar")).toHaveStyle({ height: "28%" });
  });

  test.each([
    [2, [bodyweight("2026-11-23", 80)]],
    [0, []],
  ])(
    "%s dashed lines mark the window's top and bottom, when the week has a bodyweight",
    async (count, bodyweights) => {
      jest.mocked(listBodyweights).mockResolvedValue(bodyweights);
      await renderScreen();

      await dayButton(/Monday, November 23/);
      expect(screen.queryAllByTestId("window-edge")).toHaveLength(count);
    },
  );

  test("the window widens when the week's bodyweights span more than 5 kg", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-23", 76.2),
        bodyweight("2026-11-27", 84.5),
      ]);
    await renderScreen();

    expect(await axisLabels()).toEqual(["85 kg", "76 kg"]);
  });

  test("the window moves to hold a bodyweight its centred position would cut off", async () => {
    // Average 81.2 kg would give 79 to 84, cutting off 84.9.
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-23", 80),
        bodyweight("2026-11-24", 80),
        bodyweight("2026-11-25", 80),
        bodyweight("2026-11-27", 84.9),
      ]);
    await renderScreen();

    expect(await axisLabels()).toEqual(["85 kg", "80 kg"]);
    // The lowest bodyweight sits on the base, not at 0 height.
    const monday = await dayButton("Monday, November 23, 80 kg");
    expect(within(monday).getByTestId("bar")).toHaveStyle({ height: "10%" });
  });
});

describe("header", () => {
  test("names the week by year, the month of its Monday and its number in that month, and shows its dates once", async () => {
    jest.mocked(listBodyweights).mockResolvedValue([]);
    await renderScreen();

    expect(await screen.findByText("2026 Nov Week 4")).toBeOnTheScreen();
    expect(screen.getAllByText("Nov 23 – Nov 29")).toHaveLength(1);
  });

  test("the recent trend compares the last 3 days with the 3 before them, reaching into last week", async () => {
    // Nov 25–27 average 78.8 kg; Nov 22–24 (Sunday last week) average 80 kg.
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-21", 90),
        bodyweight("2026-11-22", 79),
        bodyweight("2026-11-23", 81),
        bodyweight("2026-11-25", 79),
        bodyweight("2026-11-26", 78.6),
      ]);
    await renderScreen();

    expect(await screen.findByText("Recent trend: -1.5%")).toBeOnTheScreen();
    const averages = screen.getByLabelText("Averages: 80 kg, then 78.8 kg");
    expect(within(averages).getByText("80 kg")).toBeOnTheScreen();
    expect(within(averages).getByText("78.8 kg")).toBeOnTheScreen();
    expect(screen.queryByText(recentDefinition)).toBeNull();
  });

  test("the recent trend's '?' opens a pop-up with its name, definition and requirements, until closed", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-22", 80),
        bodyweight("2026-11-24", 80),
        bodyweight("2026-11-26", 82),
        bodyweight("2026-11-27", 82),
      ]);
    await renderScreen();
    await screen.findByText("Recent trend: +2.5%");

    await openTrendHelp("recent trend");

    expect(screen.getByText("Recent trend")).toBeOnTheScreen();
    expect(screen.getByText(recentDefinition)).toBeOnTheScreen();
    expect(
      screen.getByText("Each 3-day period needs at least 2 entries"),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/^N\/A/)).toBeNull();
    await userEvent.press(closeButton());
    expect(screen.queryByText(recentDefinition)).toBeNull();
  });

  test("a rise shows with a plus sign", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-22", 80),
        bodyweight("2026-11-24", 80),
        bodyweight("2026-11-26", 82),
        bodyweight("2026-11-27", 82),
      ]);
    await renderScreen();

    expect(await screen.findByText("Recent trend: +2.5%")).toBeOnTheScreen();
  });

  test.each([
    [
      "the last 3 days",
      [
        bodyweight("2026-11-22", 80),
        bodyweight("2026-11-23", 80),
        bodyweight("2026-11-27", 80),
      ],
    ],
    [
      "the 3 days before them",
      [
        bodyweight("2026-11-23", 80),
        bodyweight("2026-11-26", 80),
        bodyweight("2026-11-27", 80),
      ],
    ],
  ])(
    "the recent trend is N/A when %s hold fewer than 2 bodyweights",
    async (_group, attempts) => {
      jest.mocked(listBodyweights).mockResolvedValue(attempts);
      await renderScreen();

      expect(await screen.findByText("Recent trend: N/A")).toBeOnTheScreen();
      expect(screen.queryByLabelText(/Averages/)).toBeNull();
      await openTrendHelp("recent trend");
      expect(
        screen.getByText("N/A: each 3-day period needs at least 2 entries"),
      ).toBeOnTheScreen();
    },
  );
});

describe("week picker", () => {
  const cardLabels = async () =>
    (await screen.findAllByRole("button", { name: /Week \d/ })).map(
      (card) => card.props.accessibilityLabel,
    );
  const previousWeek = () =>
    screen.getByRole("button", { name: "Previous week" });
  const nextWeek = () => screen.getByRole("button", { name: "Next week" });

  test("opens on the current week, between the week before and the locked week after", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([bodyweight("2026-11-17", 80)]);
    await renderScreen();

    expect(await cardLabels()).toEqual([
      "Nov Week 3, 1 of 7 days",
      "Nov Week 4, 0 of 7 days",
      "Nov Week 5, locked",
    ]);
    expect(screen.getByRole("button", { name: /Nov Week 4/ })).toBeSelected();
    expect(screen.getByText("2026 Nov Week 4")).toBeOnTheScreen();
    expect(nextWeek()).toBeDisabled();
  });

  test("a card shows its month, then its week number, on two lines", async () => {
    jest.mocked(listBodyweights).mockResolvedValue([]);
    await renderScreen();

    const card = await screen.findByRole("button", { name: /Nov Week 4/ });
    expect(within(card).getByText("Nov")).toBeOnTheScreen();
    expect(within(card).getByText("Week 4")).toBeOnTheScreen();
  });

  test("the locked week can't be selected", async () => {
    jest.mocked(listBodyweights).mockResolvedValue([]);
    await renderScreen();

    const locked = await screen.findByRole("button", {
      name: "Nov Week 5, locked",
    });
    expect(locked).toBeDisabled();
    await userEvent.press(locked);
    await userEvent.press(nextWeek());

    expect(screen.getByText("2026 Nov Week 4")).toBeOnTheScreen();
  });

  test("the arrows move the selection a week at a time, from the week before the sign-up week to the current week", async () => {
    // Sunday November 1 is in the week of Monday October 26.
    jest.mocked(signUpDay).mockResolvedValue("2026-11-01");
    jest.mocked(listBodyweights).mockResolvedValue([]);
    await renderScreen();

    await screen.findByText("2026 Nov Week 4");
    for (let count = 0; count < 6; count++) {
      await userEvent.press(previousWeek());
    }

    expect(screen.getByText("2026 Oct Week 3")).toBeOnTheScreen();
    expect(previousWeek()).toBeDisabled();
    // The first week sits first, followed by the next two.
    expect(await cardLabels()).toEqual([
      "Oct Week 3, 0 of 7 days",
      "Oct Week 4, 0 of 7 days",
      "Nov Week 1, 0 of 7 days",
    ]);
    expect(screen.getByRole("button", { name: /Oct Week 3/ })).toBeSelected();
    await userEvent.press(nextWeek());
    expect(screen.getByText("2026 Oct Week 4")).toBeOnTheScreen();
    expect(await cardLabels()).toEqual([
      "Oct Week 3, 0 of 7 days",
      "Oct Week 4, 0 of 7 days",
      "Nov Week 1, 0 of 7 days",
    ]);
  });

  test("a user who signed up this week can reach the week before, and the locked week shows third", async () => {
    jest.mocked(signUpDay).mockResolvedValue("2026-11-25");
    jest.mocked(listBodyweights).mockResolvedValue([]);
    await renderScreen();

    await screen.findByText("2026 Nov Week 4");
    await userEvent.press(previousWeek());

    expect(screen.getByText("2026 Nov Week 3")).toBeOnTheScreen();
    expect(previousWeek()).toBeDisabled();
    expect(await cardLabels()).toEqual([
      "Nov Week 3, 0 of 7 days",
      "Nov Week 4, 0 of 7 days",
      "Nov Week 5, locked",
    ]);
  });

  test("a card's fill height shows its days with a bodyweight out of 7", async () => {
    const fullWeek = [9, 10, 11, 12, 13, 14, 15].map((date) =>
      bodyweight(`2026-11-${String(date).padStart(2, "0")}`, 80),
    );
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        ...fullWeek,
        bodyweight("2026-11-16", 80),
        bodyweight("2026-11-17", 80),
      ]);
    await renderScreen();

    await screen.findByText("2026 Nov Week 4");
    await userEvent.press(previousWeek());

    const full = screen.getByRole("button", {
      name: "Nov Week 2, 7 of 7 days",
    });
    expect(within(full).getByTestId("fill")).toHaveStyle({ height: "100%" });
    expect(
      screen.getByRole("button", { name: "Nov Week 3, 2 of 7 days" }),
    ).toBeOnTheScreen();
    const empty = screen.getByRole("button", {
      name: "Nov Week 4, 0 of 7 days",
    });
    expect(within(empty).getByTestId("fill")).toHaveStyle({ height: "0%" });
  });

  test("selecting a past week shows its chart, weight window and dates; days older than the editable window are read-only", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([
        bodyweight("2026-11-16", 78),
        bodyweight("2026-11-20", 79),
        bodyweight("2026-11-21", 80),
        bodyweight("2026-11-27", 90),
      ]);
    await renderScreen();

    const week3 = await screen.findByRole("button", {
      name: /Nov Week 3/,
    });
    await userEvent.press(week3);

    expect(week3).toBeSelected();
    expect(screen.getByText("Nov 16 – Nov 22")).toBeOnTheScreen();
    // Average 79 kg: 76.5 to 81.5, rounded to 77 to 82.
    expect(await axisLabels()).toEqual(["82 kg", "77 kg"]);
    expect(screen.queryByText("90")).toBeNull();
    const monday = screen.getByLabelText("Monday, November 16, 78 kg");
    expect(within(monday).getByText("78")).toBeOnTheScreen();
    expect(within(monday).getByText(/^M · /)).toHaveStyle({
      fontWeight: "400",
      color: "#9e9e9e",
    });
    expect(
      screen.queryByRole("button", { name: /Monday, November 16/ }),
    ).toBeNull();
    const tuesday = screen.getByLabelText(
      "Tuesday, November 17, no bodyweight",
    );
    expect(within(tuesday).getByText("?")).toBeOnTheScreen();
    // Saturday and Sunday are within today and the 6 days before it.
    expect(
      screen.getByRole("button", { name: "Saturday, November 21, 80 kg" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", {
        name: "Sunday, November 22, no bodyweight",
      }),
    ).toBeOnTheScreen();
  });

  test("tapping a read-only day does nothing", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([bodyweight("2026-11-16", 78)]);
    await renderScreen();

    await userEvent.press(
      await screen.findByRole("button", { name: /Nov Week 3/ }),
    );
    await userEvent.press(screen.getByLabelText("Monday, November 16, 78 kg"));

    expect(screen.queryByPlaceholderText("Weight in kg")).toBeNull();
  });

  test("an editable day in a past week can still be set", async () => {
    jest
      .mocked(listBodyweights)
      .mockResolvedValue([bodyweight("2026-11-16", 78)]);
    jest.mocked(saveBodyweightEntryAttempt).mockResolvedValue(undefined);
    await renderScreen();

    await userEvent.press(
      await screen.findByRole("button", { name: /Nov Week 3/ }),
    );
    await userEvent.press(
      screen.getByRole("button", {
        name: "Sunday, November 22, no bodyweight",
      }),
    );
    expect(screen.getByText("Sunday, November 22")).toBeOnTheScreen();
    await userEvent.type(field(), "79");
    await userEvent.press(saveButton());

    await waitFor(() =>
      expect(savedAttempts()).toEqual([
        expect.objectContaining({
          day: "2026-11-22",
          weightKg: 79,
          confirmed: true,
        }),
      ]),
    );
  });

  describe("a past week's header", () => {
    const previousWeek = [
      "2026-11-09",
      "2026-11-10",
      "2026-11-12",
      "2026-11-15",
    ];
    const pastWeek = ["2026-11-16", "2026-11-17", "2026-11-19", "2026-11-22"];
    const pickWeek3 = async () =>
      userEvent.press(
        await screen.findByRole("button", { name: /Nov Week 3/ }),
      );

    test("shows its weekly trend: its average against the previous week's", async () => {
      jest
        .mocked(listBodyweights)
        .mockResolvedValue([
          ...previousWeek.map((day) => bodyweight(day, 80)),
          ...pastWeek.map((day, index) => bodyweight(day, index < 2 ? 79 : 78)),
        ]);
      await renderScreen();

      await pickWeek3();

      // 78.5 kg against 80 kg.
      expect(screen.getByText("Weekly trend: -1.9%")).toBeOnTheScreen();
      expect(
        screen.getByLabelText("Averages: 80 kg, then 78.5 kg"),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/Recent trend/)).toBeNull();
      await openTrendHelp("weekly trend");
      expect(screen.getByText("Weekly trend")).toBeOnTheScreen();
      expect(screen.getByText(weeklyDefinition)).toBeOnTheScreen();
      expect(
        screen.getByText("Each week needs at least 4 entries"),
      ).toBeOnTheScreen();
      expect(screen.queryByText(/^N\/A/)).toBeNull();
      await userEvent.press(closeButton());
      expect(screen.queryByText(weeklyDefinition)).toBeNull();
    });

    test.each([
      [
        "the week",
        previousWeek,
        pastWeek.slice(1),
        "N/A: this week needs at least 4 entries",
      ],
      [
        "the previous week",
        previousWeek.slice(1),
        pastWeek,
        "N/A: the previous week needs at least 4 entries",
      ],
      [
        "each week",
        previousWeek.slice(1),
        pastWeek.slice(1),
        "N/A: each week needs at least 4 entries",
      ],
    ])(
      "the weekly trend is N/A when %s has fewer than 4 days with a bodyweight",
      async (_week, previousDays, pastDays, reason) => {
        jest
          .mocked(listBodyweights)
          .mockResolvedValue(
            [...previousDays, ...pastDays].map((day) => bodyweight(day, 80)),
          );
        await renderScreen();

        await pickWeek3();

        expect(screen.getByText("Weekly trend: N/A")).toBeOnTheScreen();
        expect(screen.queryByLabelText(/Averages/)).toBeNull();
        await openTrendHelp("weekly trend");
        expect(screen.getByText(weeklyDefinition)).toBeOnTheScreen();
        expect(screen.getByText(reason)).toBeOnTheScreen();
      },
    );

    test("returning to the current week shows the recent trend again", async () => {
      jest
        .mocked(listBodyweights)
        .mockResolvedValue(pastWeek.map((day) => bodyweight(day, 80)));
      await renderScreen();

      await pickWeek3();
      await userEvent.press(screen.getByRole("button", { name: /Nov Week 4/ }));

      expect(screen.getByText("Recent trend: N/A")).toBeOnTheScreen();
    });
  });
});
