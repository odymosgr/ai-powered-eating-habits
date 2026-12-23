import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { Stack } from "expo-router";
import { renderRouter, testRouter } from "expo-router/testing-library";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import {
  abandonLogThread,
  finishLogThread,
  getLoggedMeal,
  getOpenThread,
  type LoggedMeal,
  type OpenThread,
  parseLogThread,
  saveThreadChoices,
  sendLogMessage,
} from "@/lib/data/meal-log";
import { phoneTimezone, toDay } from "@/lib/days";
import type { ParseOutput } from "@/shared/parse-output";

import { MealLoggerScreen } from "./meal-logger-screen";
import { listen, type SpeechHandlers } from "./speech";

// A factory, so Jest never loads the real module: it needs Supabase's keys.
jest.mock("@/lib/data/meal-log", () => ({
  getOpenThread: jest.fn(),
  sendLogMessage: jest.fn(),
  parseLogThread: jest.fn(),
  finishLogThread: jest.fn(),
  getLoggedMeal: jest.fn(),
  saveThreadChoices: jest.fn(),
  abandonLogThread: jest.fn(),
}));

// The phone's speech recognizer is native, so tests play its part.
jest.mock("./speech", () => ({ listen: jest.fn() }));

// Toast with butter, and a coffee: 189 kcal, protein 6.3 g, carbs 30 g, fat 5.075 g.
const breakfast: LoggedMeal = {
  id: "meal-1",
  startDay: "2026-12-19",
  day: "2026-12-19",
  timezone: "Europe/Athens",
  time: "08:30",
  partOfDay: null,
  place: "At home",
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
    {
      key: "coffee",
      parentKey: null,
      name: "Coffee",
      unit: "cup",
      label: "A coffee",
      quantity: 1,
      portion: "normal",
      nutrition: { kcal: 2, proteinG: 0.3, carbsG: 0, fatG: 0 },
    },
    {
      key: "butter",
      parentKey: "toast",
      name: "Butter",
      unit: "pat",
      label: "Butter",
      quantity: 1,
      portion: "small",
      nutrition: { kcal: 36, proteinG: 0, carbsG: 0, fatG: 4.1 },
    },
  ],
  context: [
    {
      key: "eaten-at",
      kind: "eatenAt",
      label: "Today, 08:30",
      status: "stated",
    },
    { key: "place", kind: "place", label: "At home", status: "inferred" },
  ],
  questions: [],
  replies: [],
  guessChoices: [],
  comment: "Good job on logging your meal!",
};

const listening = { stop: jest.fn(), cancel: jest.fn() };
let hearing: SpeechHandlers;
beforeEach(() => {
  jest.mocked(parseLogThread).mockResolvedValue();
  jest.mocked(finishLogThread).mockResolvedValue();
  jest.mocked(saveThreadChoices).mockResolvedValue();
  jest.mocked(abandonLogThread).mockResolvedValue();
  jest.mocked(getLoggedMeal).mockResolvedValue(breakfast);
  jest.mocked(listen).mockImplementation((given) => {
    hearing = given;
    return listening;
  });
});

afterEach(() => {
  // renderRouter turns fake timers on.
  jest.useRealTimers();
  jest.clearAllMocks();
});

const phone = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// Pass the last render's client to come back to the screen within the same app run.
async function renderScreen(
  // With gcTime Infinity, TanStack schedules no cleanup timer to outlive the test.
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  }),
) {
  await render(
    <SafeAreaProvider initialMetrics={phone}>
      <QueryClientProvider client={queryClient}>
        <MealLoggerScreen />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  return queryClient;
}

// The screen as its route, for tests of its params.
const renderFor = (initialUrl: string) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  return renderRouter(
    {
      _layout: () => (
        <QueryClientProvider client={queryClient}>
          <Stack />
        </QueryClientProvider>
      ),
      "meal-logger": MealLoggerScreen,
    },
    { initialUrl },
  );
};

const press = async (name: string) =>
  // The dialog comes after the screen it covers.
  userEvent.press((await screen.findAllByRole("button", { name })).at(-1)!);

const field = () => screen.getByPlaceholderText("Two eggs and toast…");
const sendButton = () => screen.getByRole("button", { name: "Send" });
const sentMessages = () =>
  jest.mocked(sendLogMessage).mock.calls.map(([message]) => message);

const startedNow = () => ({
  timezone: phoneTimezone(),
  startDay: toDay(new Date()),
});

function threadWith(...texts: string[]): OpenThread {
  return {
    id: "thread-1",
    ...startedNow(),
    pinnedDay: null,
    replacedMealId: null,
    parseStatus: "parsed",
    messages: texts.map((text, i) => ({ id: `message-${i}`, text })),
    // Read, with nothing guessed: the thread is at the confirm step.
    parses: [
      {
        id: "parse-0",
        messageId: `message-${texts.length - 1}`,
        output: allStated,
        isActive: true,
      },
    ],
    choices: [],
  };
}

const readingDots = () => screen.queryByLabelText("Reading your words");

async function say(text: string) {
  await userEvent.type(
    await screen.findByPlaceholderText("Two eggs and toast…"),
    text,
  );
  await userEvent.press(sendButton());
}

test("with no open thread, asks what you ate", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  expect(await screen.findByText("What did you eat?")).toBeOnTheScreen();
  expect(
    screen.getByText("Tap the mic and say it in one sentence"),
  ).toBeOnTheScreen();
  expect(screen.getByText("Today · new meal")).toBeOnTheScreen();
});

test("reopens the open thread with its words", async () => {
  jest.mocked(getOpenThread).mockResolvedValue({
    id: "thread-1",
    ...startedNow(),
    pinnedDay: null,
    replacedMealId: null,
    parseStatus: "parsed",
    messages: [
      { id: "message-1", text: "Two eggs and toast" },
      { id: "message-2", text: "and a coffee" },
    ],
    parses: [],
    choices: [],
  });
  await renderScreen();

  expect(await screen.findByText("Two eggs and toast")).toBeOnTheScreen();
  expect(screen.getByText("and a coffee")).toBeOnTheScreen();
  expect(screen.getByText("What did you eat?")).toBeOnTheScreen();
  expect(
    screen.queryByText("Tap the mic and say it in one sentence"),
  ).not.toBeOnTheScreen();
});

test("sending saves the words in a new thread, then shows them as my bubble", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(null)
    .mockResolvedValue(threadWith("Two eggs and toast"));
  await renderScreen();

  await say("Two eggs and toast");

  expect(await screen.findByText("Two eggs and toast")).toBeOnTheScreen();
  expect(field()).toHaveDisplayValue("");
  const [sent] = sentMessages();
  expect(sent).toEqual({
    threadId: expect.any(String),
    messageId: expect.any(String),
    text: "Two eggs and toast",
    timezone: expect.any(String),
    pinnedDay: null,
    replacedMealId: null,
  });
  expect(sent.threadId).not.toBe(sent.messageId);
});

test("words sent to an open thread join it", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(threadWith("Two eggs"));
  await renderScreen();

  await say("and a coffee");

  expect(sentMessages()).toEqual([
    expect.objectContaining({ threadId: "thread-1", text: "and a coffee" }),
  ]);
});

test("a send that failed keeps the words, and its retry reuses its IDs", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(null)
    .mockResolvedValue(threadWith("Two eggs and toast"));
  jest
    .mocked(sendLogMessage)
    .mockRejectedValueOnce(new Error("Network request failed"))
    .mockResolvedValue();
  await renderScreen();

  await say("Two eggs and toast");

  expect(
    await screen.findByText("Couldn't save that. Tap Retry."),
  ).toBeOnTheScreen();
  // Locked: the first try may have landed with only its reply lost.
  expect(field()).toHaveDisplayValue("Two eggs and toast");
  expect(field()).toBeDisabled();

  await userEvent.press(screen.getByRole("button", { name: "Retry" }));

  expect(await screen.findByText("Two eggs and toast")).toBeOnTheScreen();
  expect(field()).toHaveDisplayValue("");
  expect(field()).toBeEnabled();
  const [first, retry] = sentMessages();
  expect(retry).toEqual(first);
});

test("after the words are saved, shows dots while the AI reads them, then asks to confirm", async () => {
  let finishParse = () => {};
  jest
    .mocked(parseLogThread)
    .mockReturnValue(new Promise((resolve) => (finishParse = () => resolve())));
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({
      ...threadWith("Two eggs and toast"),
      parseStatus: "pending",
    })
    .mockResolvedValue(threadWith("Two eggs and toast"));
  await renderScreen();

  await say("Two eggs and toast");

  expect(await screen.findByLabelText("Reading your words")).toBeOnTheScreen();
  expect(field()).toBeDisabled();
  const [sent] = sentMessages();
  expect(jest.mocked(parseLogThread).mock.calls[0][0]).toBe(sent.threadId);

  finishParse();

  expect(
    await screen.findByText("Everything important recorded for the meal?"),
  ).toBeOnTheScreen();
  expect(
    screen.getByText("Type or speak below to add more."),
  ).toBeOnTheScreen();
  expect(readingDots()).not.toBeOnTheScreen();
  expect(field()).toBeEnabled();
});

const retryReading = () =>
  screen.getByRole("button", { name: "Retry reading" });

test("a parse call that breaks is retried once at once, then shows Retry", async () => {
  jest
    .mocked(parseLogThread)
    .mockRejectedValue(new Error("Network request failed"));
  // The thread the words started, still pending.
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(null)
    .mockImplementation(async () => ({
      ...threadWith("Two eggs and toast"),
      id: sentMessages()[0].threadId,
      parseStatus: "pending",
    }));
  await renderScreen();

  await say("Two eggs and toast");

  expect(await screen.findByText("Couldn't read that.")).toBeOnTheScreen();
  expect(retryReading()).toBeOnTheScreen();
  expect(readingDots()).not.toBeOnTheScreen();
  expect(parseLogThread).toHaveBeenCalledTimes(2);
  expect(field()).toBeEnabled();
});

test("a parse call that breaks once costs nothing", async () => {
  jest
    .mocked(parseLogThread)
    .mockRejectedValueOnce(new Error("Network request failed"))
    .mockResolvedValue();
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(null)
    .mockResolvedValue(threadWith("Two eggs and toast"));
  await renderScreen();

  await say("Two eggs and toast");

  expect(
    await screen.findByText("Everything important recorded for the meal?"),
  ).toBeOnTheScreen();
  expect(parseLogThread).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("Couldn't read that.")).not.toBeOnTheScreen();
});

test("Retry has the AI read the words again", async () => {
  let finishParse = () => {};
  jest
    .mocked(parseLogThread)
    .mockReturnValue(new Promise((resolve) => (finishParse = () => resolve())));
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce({ ...threadWith("asdfgh"), parseStatus: "failed" })
    .mockResolvedValue(threadWith("asdfgh"));
  await renderScreen();

  await screen.findByText("Couldn't read that.");
  await userEvent.press(retryReading());

  expect(await screen.findByLabelText("Reading your words")).toBeOnTheScreen();
  expect(parseLogThread).toHaveBeenCalledWith("thread-1");

  finishParse();

  expect(
    await screen.findByText("Everything important recorded for the meal?"),
  ).toBeOnTheScreen();
  expect(parseLogThread).toHaveBeenCalledTimes(1);
});

test("opening on a pending thread with no call in flight has the AI read it again", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce({
      ...threadWith("Two eggs"),
      parseStatus: "pending",
    })
    .mockResolvedValue(threadWith("Two eggs"));
  await renderScreen();

  expect(
    await screen.findByText("Everything important recorded for the meal?"),
  ).toBeOnTheScreen();
  expect(parseLogThread).toHaveBeenCalledTimes(1);
  expect(parseLogThread).toHaveBeenCalledWith("thread-1");
});

test("coming back while the AI still reads the words doesn't ask it again", async () => {
  jest.mocked(parseLogThread).mockReturnValue(new Promise(() => {}));
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(null)
    .mockImplementation(async () => ({
      ...threadWith("Two eggs and toast"),
      id: sentMessages()[0].threadId,
      parseStatus: "pending",
    }));
  const queryClient = await renderScreen();
  await say("Two eggs and toast");
  await screen.findByLabelText("Reading your words");

  await screen.unmount();
  await renderScreen(queryClient);

  expect(await screen.findByLabelText("Reading your words")).toBeOnTheScreen();
  expect(parseLogThread).toHaveBeenCalledTimes(1);
});

// What the server holds after "and a coffee" is saved: the thread still reads
// "parsed", since only the parse function marks it pending.
function withUnreadAddMore(): OpenThread {
  const read = threadWith("Two eggs");
  return {
    ...read,
    messages: [...read.messages, { id: "message-1", text: "and a coffee" }],
  };
}

test("an Add more whose parse call breaks shows Retry, and Done waits", async () => {
  jest
    .mocked(parseLogThread)
    .mockRejectedValue(new Error("Network request failed"));
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Two eggs"))
    .mockResolvedValue(withUnreadAddMore());
  await renderScreen();

  await say("and a coffee");

  expect(await screen.findByText("Couldn't read that.")).toBeOnTheScreen();
  expect(retryReading()).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Done" })).not.toBeOnTheScreen();
  expect(parseLogThread).toHaveBeenCalledTimes(2);
});

test("opening on added words no parse has read has the AI read them", async () => {
  const read = threadWith("Two eggs");
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(withUnreadAddMore())
    .mockResolvedValue({
      ...withUnreadAddMore(),
      parses: [{ ...read.parses[0], messageId: "message-1" }],
    });
  await renderScreen();

  expect(await screen.findByRole("button", { name: "Done" })).toBeOnTheScreen();
  expect(parseLogThread).toHaveBeenCalledTimes(1);
  expect(parseLogThread).toHaveBeenCalledWith("thread-1");
});

test("a failed parse and a failed send each keep their own Retry", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValue({ ...threadWith("asdfgh"), parseStatus: "failed" });
  jest
    .mocked(sendLogMessage)
    .mockRejectedValueOnce(new Error("Network request failed"));
  await renderScreen();

  await say("two eggs");

  expect(
    await screen.findByText("Couldn't save that. Tap Retry."),
  ).toBeOnTheScreen();
  expect(retryReading()).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Retry" })).toBeOnTheScreen();
});

test("reopens a parsed thread at the confirm step", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(threadWith("Two eggs"));
  await renderScreen();

  expect(
    await screen.findByText("Everything important recorded for the meal?"),
  ).toBeOnTheScreen();
  expect(readingDots()).not.toBeOnTheScreen();
  expect(parseLogThread).not.toHaveBeenCalled();
});

test("says so when the AI couldn't read the words", async () => {
  jest.mocked(getOpenThread).mockResolvedValue({
    ...threadWith("asdfgh"),
    parseStatus: "failed",
  });
  await renderScreen();

  expect(await screen.findByText("Couldn't read that.")).toBeOnTheScreen();
  expect(retryReading()).toBeOnTheScreen();
  expect(
    screen.queryByText("Everything important recorded for the meal?"),
  ).not.toBeOnTheScreen();
  // A failed parse is the AI's answer: only Retry asks again.
  expect(parseLogThread).not.toHaveBeenCalled();
});

test("says so when the open thread can't load", async () => {
  jest
    .mocked(getOpenThread)
    .mockRejectedValue(new Error("Network request failed"));
  await renderScreen();

  expect(
    await screen.findByText("Couldn't load your meal log."),
  ).toBeOnTheScreen();
  expect(
    screen.queryByPlaceholderText("Two eggs and toast…"),
  ).not.toBeOnTheScreen();
});

test("the field stops at 500 characters", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  // The test library's paste ignores the limit, which the phone keeps, so only the end is typed.
  await userEvent.paste(
    await screen.findByPlaceholderText("Two eggs and toast…"),
    "a".repeat(498),
  );
  await userEvent.type(field(), "bcd");

  expect(field()).toHaveDisplayValue(`${"a".repeat(498)}bc`);
});

test("tapping the mic listens, and the spoken words fill the field", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Speak" }));

  expect(listen).toHaveBeenCalledTimes(1);
  expect(field()).toBeDisabled();
  await act(() => hearing.onWords("Two eggs", false));
  await act(() => hearing.onWords("Two eggs and toast", false));
  expect(field()).toHaveDisplayValue("Two eggs and toast");

  await userEvent.press(screen.getByRole("button", { name: "Stop listening" }));
  expect(listening.stop).toHaveBeenCalled();
  await act(() => hearing.onEnd());

  expect(field()).toHaveDisplayValue("Two eggs and toast");
  expect(field()).toBeEnabled();
  expect(sendLogMessage).not.toHaveBeenCalled();
});

test("spoken words are sent like typed ones", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(null)
    .mockResolvedValue(threadWith("Two eggs and toast"));
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Speak" }));
  await act(() => hearing.onWords("Two eggs and toast", true));
  await act(() => hearing.onEnd());
  await userEvent.press(sendButton());

  expect(await screen.findByText("Two eggs and toast")).toBeOnTheScreen();
  expect(sentMessages()).toEqual([
    expect.objectContaining({ text: "Two eggs and toast" }),
  ]);
});

test("listening goes on through pauses, adding each sentence", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Speak" }));
  await act(() => hearing.onWords("Two eggs", true));
  await act(() => hearing.onWords(" and toast", false));
  expect(field()).toHaveDisplayValue("Two eggs and toast");
  await act(() => hearing.onWords("and toast with butter", true));
  await act(() => hearing.onWords("and coffee", false));

  expect(field()).toHaveDisplayValue(
    "Two eggs and toast with butter and coffee",
  );
  expect(
    screen.getByRole("button", { name: "Stop listening" }),
  ).toBeOnTheScreen();
  expect(listening.stop).not.toHaveBeenCalled();
});

test("listening starts afresh after a stop", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Speak" }));
  await act(() => hearing.onWords("Two eggs", true));
  await act(() => hearing.onEnd());
  await userEvent.clear(field());
  await userEvent.press(screen.getByRole("button", { name: "Speak" }));
  await act(() => hearing.onWords("Toast", false));

  expect(field()).toHaveDisplayValue("Toast");
});

test("spoken words stop at 500 characters, and so does listening", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Speak" }));
  await act(() => hearing.onWords("a".repeat(600), false));

  expect(field()).toHaveDisplayValue("a".repeat(500));
  expect(listening.stop).toHaveBeenCalled();
});

test.each([
  ["denied", "Turn on the microphone in Settings, or type instead."],
  ["no-speech", "Didn't catch that. Tap the mic to try again."],
  ["failed", "Couldn't listen. Try again, or type instead."],
] as const)("a %s mic says so", async (problem, message) => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Speak" }));
  await act(() => hearing.onEnd(problem));

  expect(screen.getByText(message)).toBeOnTheScreen();
  expect(field()).toBeEnabled();

  await userEvent.press(screen.getByRole("button", { name: "Speak" }));
  expect(screen.queryByText(message)).not.toBeOnTheScreen();
});

test("a mic message goes once you type instead", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Speak" }));
  await act(() => hearing.onEnd("no-speech"));
  await userEvent.type(field(), "Two eggs");

  expect(
    screen.queryByText("Didn't catch that. Tap the mic to try again."),
  ).not.toBeOnTheScreen();
});

test("leaving the screen while listening stops the mic", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Speak" }));
  await screen.unmount();

  expect(listening.cancel).toHaveBeenCalled();
});

const doneButton = () => screen.getByRole("button", { name: "Done" });
const finishedThreads = () =>
  jest.mocked(finishLogThread).mock.calls.map(([done]) => done);

test("Done finishes the log, then shows the meal in place of the thread", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  expect(
    await screen.findByRole("header", { name: "Breakfast" }),
  ).toBeOnTheScreen();
  const [done] = finishedThreads();
  expect(done).toEqual({
    threadId: "thread-1",
    mealEventId: expect.any(String),
  });
  expect(getLoggedMeal).toHaveBeenCalledWith(done.mealEventId);
  expect(screen.queryByText("Toast and coffee")).not.toBeOnTheScreen();
  expect(screen.queryByText("Today · new meal")).not.toBeOnTheScreen();
  expect(
    screen.queryByPlaceholderText("Two eggs and toast…"),
  ).not.toBeOnTheScreen();
});

test("while Done finishes the log, its button shows dots and can't be tapped again", async () => {
  let finish = () => {};
  jest
    .mocked(finishLogThread)
    .mockReturnValue(new Promise((resolve) => (finish = () => resolve())));
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  expect(doneButton()).toBeBusy();
  expect(doneButton()).toBeDisabled();
  expect(field()).toBeDisabled();
  expect(screen.queryByText("Done ✓")).not.toBeOnTheScreen();

  await act(async () => finish());

  expect(
    await screen.findByRole("header", { name: "Breakfast" }),
  ).toBeOnTheScreen();
  expect(finishLogThread).toHaveBeenCalledTimes(1);
});

test("the meal card groups each meal item with its extras, then the context", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  // Each section reads as one: the item, then its extras.
  expect(
    await screen.findByLabelText("2 slices of toast, Butter"),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText("A coffee")).toBeOnTheScreen();
  expect(screen.getByLabelText("Today, 08:30, At home")).toBeOnTheScreen();
});

test("the meal card shows the scaled totals as a rough estimate", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  expect(await screen.findByText("≈ 189 kcal")).toBeOnTheScreen();
  expect(
    screen.getByText("Protein 6 g · Carbs 30 g · Fat 5 g"),
  ).toBeOnTheScreen();
  expect(screen.getByText("Rough estimate")).toBeOnTheScreen();
});

test("the meal comes with Success!, then the dietitian's comment saved on it", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  expect(await screen.findByText("Success!")).toBeOnTheScreen();
  expect(screen.getByText("Good job on logging your meal!")).toBeOnTheScreen();
});

test("Log another meal starts afresh", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));
  await userEvent.press(
    await screen.findByRole("button", { name: "Log another meal" }),
  );

  expect(
    screen.getByText("Tap the mic and say it in one sentence"),
  ).toBeOnTheScreen();
  expect(screen.queryByText("Breakfast")).not.toBeOnTheScreen();
});

test("Go back returns to the screen the log was opened from", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await renderRouter(
    {
      _layout: () => (
        <QueryClientProvider client={queryClient}>
          <Stack />
        </QueryClientProvider>
      ),
      "meal-room": () => <Text>The Meal Room</Text>,
      "meal-logger": MealLoggerScreen,
    },
    { initialUrl: "/meal-room" },
  );
  await testRouter.push("/meal-logger");

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));
  await userEvent.press(await screen.findByRole("button", { name: "Go back" }));

  expect(await screen.findByText("The Meal Room")).toBeOnTheScreen();
  expect(screen).toHavePathname("/meal-room");
});

test("a Done that failed says so, and tapping Done again reuses the meal event's ID", async () => {
  jest
    .mocked(finishLogThread)
    .mockRejectedValueOnce(new Error("Network request failed"))
    .mockResolvedValue();
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(threadWith("Toast and coffee"));
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  expect(
    await screen.findByText("Couldn't finish the log. Tap Done to try again."),
  ).toBeOnTheScreen();

  await userEvent.press(doneButton());

  expect(
    await screen.findByRole("header", { name: "Breakfast" }),
  ).toBeOnTheScreen();
  const [first, retry] = finishedThreads();
  expect(retry).toEqual(first);
});

test("Done isn't offered until the AI has read the words", async () => {
  jest.mocked(parseLogThread).mockReturnValue(new Promise(() => {}));
  jest.mocked(getOpenThread).mockResolvedValue({
    ...threadWith("Toast"),
    parseStatus: "pending",
  });
  await renderScreen();

  expect(await screen.findByLabelText("Reading your words")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Done" })).not.toBeOnTheScreen();
});

// Toast with butter (a guess), a coffee with milk (a guess), when (a guess: the
// log time) and where (a guess).
const toastAndCoffee: ParseOutput = {
  mealName: "Breakfast",
  occasion: "meal",
  eatenAt: {
    label: "Just now",
    status: "inferred",
    daysAgo: 0,
    time: "08:30",
    partOfDay: null,
  },
  items: [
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
      amount: { quantity: 1, unit: "pat", portion: "small" },
      nutrition: { kcal: 36, proteinG: 0, carbsG: 0, fatG: 4.1 },
    },
    {
      key: "coffee",
      parentKey: null,
      name: "Coffee",
      label: "A coffee",
      status: "inferred",
      amount: { quantity: 1, unit: "cup", portion: "normal" },
      nutrition: { kcal: 2, proteinG: 0.3, carbsG: 0, fatG: 0 },
    },
    {
      key: "milk",
      parentKey: "coffee",
      name: "Milk",
      label: "With milk",
      status: "inferred",
      amount: { quantity: 1, unit: "splash", portion: "normal" },
      nutrition: { kcal: 10, proteinG: 0.5, carbsG: 1, fatG: 0.5 },
    },
  ],
  context: [
    { key: "home", kind: "place", label: "At home", status: "inferred" },
  ],
  questions: [],
};

const allStated: ParseOutput = {
  ...toastAndCoffee,
  eatenAt: { ...toastAndCoffee.eatenAt, status: "stated" },
  items: toastAndCoffee.items.map((item) => ({ ...item, status: "stated" })),
  context: [],
};

function guessingThread(
  choices: OpenThread["choices"] = [],
  output: ParseOutput = toastAndCoffee,
): OpenThread {
  return {
    ...threadWith("Toast and coffee"),
    parses: [{ id: "parse-1", messageId: "message-0", output, isActive: true }],
    choices,
  };
}

const lockInfo = () => screen.getByRole("button", { name: "Lock info" });
const savedChoices = () =>
  jest.mocked(saveThreadChoices).mock.calls.map(([choices]) => choices);

test("shows what the AI understood, its guesses droppable, before the confirm step", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(guessingThread());
  await renderScreen();

  expect(
    await screen.findByText("Here's what I understood:"),
  ).toBeOnTheScreen();
  expect(
    screen.getByText("Dashed: my guess. Tap × to drop it."),
  ).toBeOnTheScreen();
  // What I said is solid, never droppable.
  expect(screen.getByText("2 slices of toast")).toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: "Drop 2 slices of toast" }),
  ).not.toBeOnTheScreen();
  for (const guess of [
    "Butter",
    "A coffee",
    "With milk",
    "Just now",
    "At home",
  ]) {
    expect(
      screen.getByRole("button", { name: `Drop ${guess}` }),
    ).toBeOnTheScreen();
  }
  expect(
    screen.queryByText("Everything important recorded for the meal?"),
  ).not.toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Done" })).not.toBeOnTheScreen();
});

test("a dropped guess is restored with a tap", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(guessingThread());
  await renderScreen();

  await userEvent.press(
    await screen.findByRole("button", { name: "Drop At home" }),
  );
  expect(
    screen.queryByRole("button", { name: "Drop At home" }),
  ).not.toBeOnTheScreen();

  await userEvent.press(
    screen.getByRole("button", { name: "Restore At home" }),
  );

  expect(
    screen.getByRole("button", { name: "Drop At home" }),
  ).toBeOnTheScreen();
  expect(saveThreadChoices).not.toHaveBeenCalled();
  // Lock info saves each tap, in order, and keeps the restored guess.
  await userEvent.press(lockInfo());

  const [saved] = savedChoices();
  expect(
    saved
      .filter((choice) => choice.targetKey === "home")
      .map((choice) => choice.kind),
  ).toEqual(["drop", "restore", "lock"]);
});

test("dropping a main item drops its extras with it", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(guessingThread());
  await renderScreen();

  await userEvent.press(
    await screen.findByRole("button", { name: "Drop A coffee" }),
  );

  expect(screen.getByText("With milk")).toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: "Drop With milk" }),
  ).not.toBeOnTheScreen();
  // Neither kept nor dropped by the user: Done leaves it out with its item.
  await userEvent.press(lockInfo());
  const [saved] = savedChoices();
  expect(saved.filter((choice) => choice.targetKey === "milk")).toEqual([]);
});

test("Lock info saves the drops and keeps the rest, then asks to confirm", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(guessingThread())
    .mockResolvedValue(
      guessingThread([
        { parseId: "parse-1", kind: "drop", targetKey: "home", value: null },
        { parseId: "parse-1", kind: "lock", targetKey: "butter", value: null },
        { parseId: "parse-1", kind: "lock", targetKey: "coffee", value: null },
        { parseId: "parse-1", kind: "lock", targetKey: "milk", value: null },
        {
          parseId: "parse-1",
          kind: "lock",
          targetKey: "eaten-at",
          value: null,
        },
      ]),
    );
  await renderScreen();

  await userEvent.press(
    await screen.findByRole("button", { name: "Drop At home" }),
  );
  await userEvent.press(lockInfo());

  expect(
    await screen.findByText("Everything important recorded for the meal?"),
  ).toBeOnTheScreen();
  const [saved] = savedChoices();
  expect(saved.map(({ kind, targetKey }) => ({ kind, targetKey }))).toEqual(
    expect.arrayContaining([
      { kind: "drop", targetKey: "home" },
      { kind: "lock", targetKey: "butter" },
      { kind: "lock", targetKey: "coffee" },
      { kind: "lock", targetKey: "milk" },
      { kind: "lock", targetKey: "eaten-at" },
    ]),
  );
  expect(saved).toHaveLength(5);
  for (const choice of saved) {
    expect(choice).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        threadId: "thread-1",
        parseId: "parse-1",
        value: null,
      }),
    );
  }
  expect(new Set(saved.map((choice) => choice.id)).size).toBe(5);
  // The guesses stay in the thread, no longer droppable.
  expect(screen.getByText("At home")).toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: /^(Drop|Restore) / }),
  ).not.toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: "Lock info" }),
  ).not.toBeOnTheScreen();
});

test("the guesses step is skipped when the AI made no new guesses", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(guessingThread([], allStated));
  await renderScreen();

  expect(
    await screen.findByText("Everything important recorded for the meal?"),
  ).toBeOnTheScreen();
  expect(screen.queryByText("Here's what I understood:")).not.toBeOnTheScreen();
});

test("the guesses step is skipped when every guess was already chosen", async () => {
  // Chosen against the first read, before the user added more.
  jest.mocked(getOpenThread).mockResolvedValue({
    ...threadWith("Toast and coffee", "that's all"),
    parses: [
      {
        id: "parse-0",
        messageId: "message-0",
        output: toastAndCoffee,
        isActive: false,
      },
      {
        id: "parse-1",
        messageId: "message-1",
        output: toastAndCoffee,
        isActive: true,
      },
    ],
    choices: ["butter", "coffee", "milk", "home", "eaten-at"].map(
      (targetKey) => ({
        parseId: "parse-0",
        kind: "lock" as const,
        targetKey,
        value: null,
      }),
    ),
  });
  await renderScreen();

  // Only the first read's guesses, then a confirm step after each read.
  expect(await screen.findByRole("button", { name: "Done" })).toBeOnTheScreen();
  expect(screen.getAllByText("Here's what I understood:")).toHaveLength(1);
  expect(
    screen.getAllByText("Everything important recorded for the meal?"),
  ).toHaveLength(2);
  expect(
    screen.queryByRole("button", { name: "Lock info" }),
  ).not.toBeOnTheScreen();
});

test("a Lock info that failed says so, and tapping it again saves", async () => {
  jest
    .mocked(saveThreadChoices)
    .mockRejectedValueOnce(new Error("Network request failed"))
    .mockResolvedValue();
  jest.mocked(getOpenThread).mockResolvedValue(guessingThread());
  await renderScreen();

  await userEvent.press(
    await screen.findByRole("button", { name: "Lock info" }),
  );

  expect(
    await screen.findByText("Couldn't save that. Tap Lock info to try again."),
  ).toBeOnTheScreen();

  await userEvent.press(lockInfo());

  expect(saveThreadChoices).toHaveBeenCalledTimes(2);
  expect(
    screen.queryByText("Couldn't save that. Tap Lock info to try again."),
  ).not.toBeOnTheScreen();
});

// The thread's texts, top to bottom.
function textsInOrder(): string[] {
  const texts: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === "string") texts.push(node);
    else if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object" && "children" in node)
      walk((node as { children: unknown }).children);
  };
  walk(screen.toJSON());
  return texts;
}

// "Toast" read as toast (stated) with butter (a guess), the guesses locked;
// then "and a coffee" read again, adding a coffee with milk (a guess).
const toastOnly: ParseOutput = {
  ...toastAndCoffee,
  items: toastAndCoffee.items.filter((item) =>
    ["toast", "butter"].includes(item.key),
  ),
  context: [],
};
const toastThenCoffee: OpenThread = {
  ...threadWith("Toast", "and a coffee"),
  parses: [
    {
      id: "parse-1",
      messageId: "message-0",
      output: toastOnly,
      isActive: false,
    },
    {
      id: "parse-2",
      messageId: "message-1",
      output: {
        ...toastAndCoffee,
        items: toastAndCoffee.items.map((item) =>
          item.key === "coffee" ? { ...item, status: "stated" } : item,
        ),
        context: [],
      },
      isActive: true,
    },
  ],
  choices: [
    { parseId: "parse-1", kind: "lock", targetKey: "butter", value: null },
    { parseId: "parse-1", kind: "lock", targetKey: "eaten-at", value: null },
  ],
};

test("after adding more, earlier steps stay where they were and the new guesses show only what's new", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(toastThenCoffee);
  await renderScreen();

  expect(
    await screen.findByRole("button", { name: "Drop With milk" }),
  ).toBeOnTheScreen();
  const texts = textsInOrder();
  const at = (text: string) => texts.findIndex((t) => t.includes(text));
  const understood = texts.flatMap((t, i) =>
    t === "Here's what I understood:" ? [i] : [],
  );
  expect(understood).toHaveLength(2);
  // Toast, its guesses and the confirm step, then the added words, then only
  // what they added.
  expect(at("Toast")).toBeLessThan(understood[0]);
  expect(at("2 slices of toast")).toBeGreaterThan(understood[0]);
  expect(at("Butter")).toBeGreaterThan(understood[0]);
  expect(at("Everything important recorded for the meal?")).toBeGreaterThan(
    at("Butter"),
  );
  expect(at("and a coffee")).toBeGreaterThan(
    at("Everything important recorded for the meal?"),
  );
  expect(understood[1]).toBeGreaterThan(at("and a coffee"));
  expect(at("A coffee")).toBeGreaterThan(understood[1]);
  expect(screen.getAllByText("2 slices of toast")).toHaveLength(1);
  expect(screen.getAllByText("Butter")).toHaveLength(1);
  // Only the latest step is interactive.
  expect(screen.getAllByRole("button", { name: "Lock info" })).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Done" })).not.toBeOnTheScreen();
});

test("while added words are read, the earlier steps stay in the thread", async () => {
  jest.mocked(parseLogThread).mockReturnValue(new Promise(() => {}));
  jest.mocked(getOpenThread).mockResolvedValue({
    ...toastThenCoffee,
    parseStatus: "pending",
    parses: [{ ...toastThenCoffee.parses[0], isActive: true }],
  });
  await renderScreen();

  expect(await screen.findByLabelText("Reading your words")).toBeOnTheScreen();
  expect(screen.getByText("Butter")).toBeOnTheScreen();
  expect(
    screen.getByText("Everything important recorded for the meal?"),
  ).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Done" })).not.toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: "Lock info" }),
  ).not.toBeOnTheScreen();
});

test("added words not yet read show no step of their own, even before the thread is marked pending", async () => {
  // Saved, but the parse function hasn't marked the thread pending yet: the
  // active parse still read the earlier words.
  jest.mocked(getOpenThread).mockResolvedValue({
    ...threadWith("Toast and coffee", "and a banana"),
    parses: [
      {
        id: "parse-0",
        messageId: "message-0",
        output: allStated,
        isActive: true,
      },
    ],
  });
  await renderScreen();

  expect(await screen.findByText("and a banana")).toBeOnTheScreen();
  expect(
    screen.getAllByText("Everything important recorded for the meal?"),
  ).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Done" })).not.toBeOnTheScreen();
});

// Toast with butter and a coffee, all stated, and what the AI asks about them.
const breadQuestion: ParseOutput["questions"][number] = {
  key: "bread",
  text: "What bread was the toast?",
  itemKey: "toast",
  sets: null,
  answers: ["White", "Whole-grain", "Sourdough"],
};
const placeQuestion: ParseOutput["questions"][number] = {
  key: "where",
  text: "Where did you eat?",
  itemKey: null,
  sets: "place",
  answers: ["home", "work", "onTheGo"],
};
const asking: ParseOutput = {
  ...allStated,
  questions: [breadQuestion, placeQuestion],
};

function askingThread(
  choices: OpenThread["choices"] = [],
  output: ParseOutput = asking,
): OpenThread {
  return guessingThread(choices, output);
}

const answered = (
  targetKey: string,
  value: string | null,
): OpenThread["choices"][number] => ({
  parseId: "parse-1",
  kind: value === null ? "skip" : "answer",
  targetKey,
  value,
});

test("asks the AI's questions one at a time, its answers as buttons, with Skip", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(askingThread());
  await renderScreen();

  expect(
    await screen.findByText("What bread was the toast?"),
  ).toBeOnTheScreen();
  for (const answer of ["White", "Whole-grain", "Sourdough"]) {
    expect(screen.getByRole("button", { name: answer })).toBeOnTheScreen();
  }
  expect(screen.getByRole("button", { name: "Skip" })).toBeOnTheScreen();
  expect(screen.queryByText("Where did you eat?")).not.toBeOnTheScreen();
  expect(
    screen.queryByText("Everything important recorded for the meal?"),
  ).not.toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Done" })).not.toBeOnTheScreen();
});

test("one tap answers: it's saved, shown as my bubble, and the next question follows", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(askingThread())
    .mockResolvedValue(askingThread([answered("bread", "Whole-grain")]));
  await renderScreen();

  await userEvent.press(
    await screen.findByRole("button", { name: "Whole-grain" }),
  );

  expect(await screen.findByText("Where did you eat?")).toBeOnTheScreen();
  expect(savedChoices()).toEqual([
    [
      {
        id: expect.any(String),
        threadId: "thread-1",
        parseId: "parse-1",
        kind: "answer",
        targetKey: "bread",
        value: "Whole-grain",
      },
    ],
  ]);
  // Answered and locked: my bubble, no buttons left.
  expect(screen.getByText("Whole-grain")).toBeOnTheScreen();
  expect(
    screen.queryByRole("button", { name: "Whole-grain" }),
  ).not.toBeOnTheScreen();
  // Places read as words.
  for (const answer of ["Home", "Work", "On the go"]) {
    expect(screen.getByRole("button", { name: answer })).toBeOnTheScreen();
  }
});

test("Skip saves a skip, shown as my bubble", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(askingThread())
    .mockResolvedValue(askingThread([answered("bread", null)]));
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Skip" }));

  expect(await screen.findByText("Where did you eat?")).toBeOnTheScreen();
  expect(savedChoices()).toEqual([
    [
      expect.objectContaining({
        kind: "skip",
        targetKey: "bread",
        value: null,
      }),
    ],
  ]);
  expect(screen.getByText("Skipped")).toBeOnTheScreen();
});

// Code's question about when, asked only once the guessed time is dropped.
const whenQuestion: ParseOutput["questions"][number] = {
  key: "eaten-at-when",
  text: "When did you eat this?",
  itemKey: null,
  sets: "partOfDay",
  answers: ["now", "morning", "lunchtime", "afternoon", "evening", "lateNight"],
};
const guessedTime: ParseOutput = {
  ...toastAndCoffee,
  questions: [whenQuestion],
};
const locked = (...keys: string[]): OpenThread["choices"] =>
  keys.map((targetKey) => ({
    parseId: "parse-1",
    kind: "lock",
    targetKey,
    value: null,
  }));

test("a kept guessed time asks nothing about when", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValue(
      guessingThread(
        locked("butter", "coffee", "milk", "eaten-at", "home"),
        guessedTime,
      ),
    );
  await renderScreen();

  expect(await screen.findByRole("button", { name: "Done" })).toBeOnTheScreen();
  expect(screen.queryByText("When did you eat this?")).not.toBeOnTheScreen();
});

test("a dropped guessed time asks when, first", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(
    guessingThread(
      [
        ...locked("butter", "coffee", "milk", "home"),
        {
          parseId: "parse-1",
          kind: "drop",
          targetKey: "eaten-at",
          value: null,
        },
      ],
      { ...guessedTime, questions: [breadQuestion, whenQuestion] },
    ),
  );
  await renderScreen();

  expect(await screen.findByText("When did you eat this?")).toBeOnTheScreen();
  for (const answer of [
    "Just now",
    "Morning",
    "Lunchtime",
    "Afternoon",
    "Evening",
    "Late night",
  ]) {
    expect(screen.getByRole("button", { name: answer })).toBeOnTheScreen();
  }
  expect(screen.getByRole("button", { name: "Skip" })).toBeOnTheScreen();
  expect(screen.queryByText("What bread was the toast?")).not.toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Done" })).not.toBeOnTheScreen();
});

test("once every question is answered or skipped, asks to confirm", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValue(
      askingThread([answered("bread", "White"), answered("where", null)]),
    );
  await renderScreen();

  expect(await screen.findByRole("button", { name: "Done" })).toBeOnTheScreen();
  const texts = textsInOrder();
  expect(texts.indexOf("What bread was the toast?")).toBeLessThan(
    texts.indexOf("White"),
  );
  expect(texts.indexOf("White")).toBeLessThan(
    texts.indexOf("Where did you eat?"),
  );
  expect(texts.indexOf("Where did you eat?")).toBeLessThan(
    texts.indexOf("Skipped"),
  );
  expect(texts.indexOf("Skipped")).toBeLessThan(
    texts.indexOf("Everything important recorded for the meal?"),
  );
  expect(screen.queryByRole("button", { name: "Skip" })).not.toBeOnTheScreen();
});

test("asks at most 5 questions per response", async () => {
  const questions = [1, 2, 3, 4, 5, 6].map((n) => ({
    ...breadQuestion,
    key: `question-${n}`,
    text: `Question ${n}?`,
  }));
  jest.mocked(getOpenThread).mockResolvedValue(
    askingThread(
      questions.slice(0, 5).map((q) => answered(q.key, "White")),
      { ...allStated, questions },
    ),
  );
  await renderScreen();

  expect(await screen.findByRole("button", { name: "Done" })).toBeOnTheScreen();
  expect(screen.getByText("Question 5?")).toBeOnTheScreen();
  expect(screen.queryByText("Question 6?")).not.toBeOnTheScreen();
});

test("the limit of 5 is per response: words added later get their own questions", async () => {
  const firstFive = [1, 2, 3, 4, 5].map((n) => ({
    ...breadQuestion,
    key: `question-${n}`,
    text: `Question ${n}?`,
  }));
  const coffeeQuestion = {
    ...breadQuestion,
    key: "milk",
    text: "Any milk in the coffee?",
    itemKey: "coffee",
    answers: ["Yes", "No"],
  };
  jest.mocked(getOpenThread).mockResolvedValue({
    ...threadWith("Toast", "and a coffee"),
    parses: [
      {
        id: "parse-1",
        messageId: "message-0",
        output: { ...allStated, questions: firstFive },
        isActive: false,
      },
      {
        id: "parse-2",
        messageId: "message-1",
        output: { ...allStated, questions: [...firstFive, coffeeQuestion] },
        isActive: true,
      },
    ],
    choices: firstFive.map((q) => answered(q.key, "White")),
  });
  await renderScreen();

  expect(await screen.findByText("Any milk in the coffee?")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Yes" })).toBeOnTheScreen();
  // Answered in the first response, so not asked again.
  expect(screen.getAllByText("Question 1?")).toHaveLength(1);
});

test("after Add more, an answered place question isn't asked again, and its answer still shows on the card", async () => {
  jest.mocked(getOpenThread).mockResolvedValue({
    ...threadWith("Toast", "and a coffee"),
    parses: [
      {
        id: "parse-1",
        messageId: "message-0",
        output: { ...allStated, questions: [placeQuestion] },
        isActive: false,
      },
      {
        id: "parse-2",
        messageId: "message-1",
        // Code asks where under the same key in every parse.
        output: { ...allStated, questions: [placeQuestion] },
        isActive: true,
      },
    ],
    choices: [answered("where", "work")],
  });
  jest.mocked(getLoggedMeal).mockResolvedValue({
    ...breakfast,
    questions: [placeQuestion],
    replies: [{ targetKey: "where", value: "work" }],
  });
  await renderScreen();

  expect(await screen.findByRole("button", { name: "Done" })).toBeOnTheScreen();
  expect(screen.getAllByText("Where did you eat?")).toHaveLength(1);

  await userEvent.press(screen.getByRole("button", { name: "Done" }));
  expect(await screen.findByLabelText("Today, 08:30, Work")).toBeOnTheScreen();
});

test("the questions wait for the guesses to be locked", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValue(
      askingThread([], { ...toastAndCoffee, questions: asking.questions }),
    );
  await renderScreen();

  expect(
    await screen.findByRole("button", { name: "Lock info" }),
  ).toBeOnTheScreen();
  expect(screen.queryByText("What bread was the toast?")).not.toBeOnTheScreen();
});

test("an answer that failed to save says so, and a tap saves it again", async () => {
  jest
    .mocked(saveThreadChoices)
    .mockRejectedValueOnce(new Error("Network request failed"))
    .mockResolvedValue();
  jest.mocked(getOpenThread).mockResolvedValue(askingThread());
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "White" }));

  expect(
    await screen.findByText("Couldn't save that. Tap an answer to try again."),
  ).toBeOnTheScreen();

  await userEvent.press(screen.getByRole("button", { name: "White" }));

  expect(saveThreadChoices).toHaveBeenCalledTimes(2);
});

test("the meal card shows each answer with its item, and context answers with the context", async () => {
  const company: ParseOutput["questions"][number] = {
    key: "with-whom",
    text: "Who were you with?",
    itemKey: null,
    sets: "company",
    answers: ["alone", "family"],
  };
  const butterAmount: ParseOutput["questions"][number] = {
    key: "how-much-butter",
    text: "How much butter?",
    itemKey: "butter",
    sets: "portion",
    answers: ["small", "large"],
  };
  const milk: ParseOutput["questions"][number] = {
    key: "milk",
    text: "Any milk?",
    itemKey: "coffee",
    sets: null,
    answers: ["Oat", "Cow's"],
  };
  jest.mocked(getLoggedMeal).mockResolvedValue({
    ...breakfast,
    questions: [breadQuestion, butterAmount, milk, placeQuestion, company],
    replies: [
      { targetKey: "bread", value: "Sourdough" },
      // The latest reply wins.
      { targetKey: "bread", value: "Whole-grain" },
      { targetKey: "how-much-butter", value: "large" },
      { targetKey: "milk", value: "Oat" },
      { targetKey: "milk", value: null },
      { targetKey: "where", value: null },
      { targetKey: "with-whom", value: "family" },
      // Not offered by the parse, or not asked by it.
      { targetKey: "where", value: "the moon" },
      { targetKey: "drink", value: "Tea" },
    ],
  });
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  // An extra's answer joins its main item; skipped questions are left off.
  expect(
    await screen.findByLabelText(
      "2 slices of toast, Butter, Whole-grain, Large",
    ),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText("A coffee")).toBeOnTheScreen();
  expect(
    screen.getByLabelText("Today, 08:30, At home, Family"),
  ).toBeOnTheScreen();
});

test("on the meal card, a place or company answer replaces the guess about it", async () => {
  jest.mocked(getLoggedMeal).mockResolvedValue({
    ...breakfast,
    questions: [placeQuestion],
    replies: [{ targetKey: "where", value: "work" }],
  });
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  expect(await screen.findByLabelText("Today, 08:30, Work")).toBeOnTheScreen();
  expect(screen.queryByText("At home")).not.toBeOnTheScreen();
});

test("on the meal card, dropped guesses about the context are left off, and a when answer joins it", async () => {
  jest.mocked(getLoggedMeal).mockResolvedValue({
    ...breakfast,
    context: [
      {
        key: "eaten-at",
        kind: "eatenAt",
        label: "Just now",
        status: "inferred",
      },
      { key: "home", kind: "place", label: "At home", status: "inferred" },
      {
        key: "friends",
        kind: "company",
        label: "With friends",
        status: "inferred",
      },
    ],
    questions: [whenQuestion],
    replies: [{ targetKey: "eaten-at-when", value: "morning" }],
    guessChoices: [
      { kind: "drop", targetKey: "eaten-at" },
      { kind: "drop", targetKey: "home" },
      { kind: "drop", targetKey: "friends" },
      // The latest choice wins.
      { kind: "restore", targetKey: "friends" },
    ],
  });
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  expect(
    await screen.findByLabelText("With friends, Morning"),
  ).toBeOnTheScreen();
  expect(screen.queryByText("Just now")).not.toBeOnTheScreen();
  expect(screen.queryByText("At home")).not.toBeOnTheScreen();
});

test("on the meal card, a how-many answer reads × n when the unit is the food, else n units", async () => {
  const item = (key: string, name: string, unit: string) => ({
    key,
    parentKey: null,
    name,
    label: name,
    unit,
    quantity: 2,
    portion: null,
    nutrition: { kcal: 70, proteinG: 6, carbsG: 0.5, fatG: 5 },
  });
  const howMany = (itemKey: string): ParseOutput["questions"][number] => ({
    key: `how-many-${itemKey}`,
    text: "How many?",
    itemKey,
    sets: "quantity",
    answers: ["1", "3", "5"],
  });
  jest.mocked(getLoggedMeal).mockResolvedValue({
    ...breakfast,
    items: [
      item("eggs", "Eggs", "egg"),
      item("almonds", "Almonds", "handful"),
      item("toast", "Toast", "slice"),
    ],
    questions: [howMany("eggs"), howMany("almonds"), howMany("toast")],
    replies: [
      { targetKey: "how-many-eggs", value: "3" },
      { targetKey: "how-many-almonds", value: "5" },
      { targetKey: "how-many-toast", value: "1" },
    ],
  });
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Eggs, almonds and toast"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  expect(await screen.findByLabelText("Eggs, × 3")).toBeOnTheScreen();
  expect(screen.getByLabelText("Almonds, 5 handfuls")).toBeOnTheScreen();
  expect(screen.getByLabelText("Toast, 1 slice")).toBeOnTheScreen();
});

test("on the meal card, a place the later words state shows, though its guess was dropped", async () => {
  jest.mocked(getLoggedMeal).mockResolvedValue({
    ...breakfast,
    context: [
      {
        key: "eaten-at",
        kind: "eatenAt",
        label: "Today, 08:30",
        status: "stated",
      },
      // Code keeps the place chip's key across re-parses.
      { key: "place", kind: "place", label: "At work", status: "stated" },
    ],
    guessChoices: [{ kind: "drop", targetKey: "place" }],
  });
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee", "I was at work"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  expect(
    await screen.findByLabelText("Today, 08:30, At work"),
  ).toBeOnTheScreen();
});

const startOver = () => screen.queryByRole("button", { name: "Start over" });

test("Start over abandons the thread and asks afresh what you ate", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(
    await screen.findByRole("button", { name: "Start over" }),
  );

  expect(abandonLogThread).toHaveBeenCalledWith("thread-1");
  expect(
    await screen.findByText("Tap the mic and say it in one sentence"),
  ).toBeOnTheScreen();
  expect(startOver()).not.toBeOnTheScreen();
});

test("Start over shows only once the thread has started", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  await renderScreen();

  await screen.findByText("What did you eat?");

  expect(startOver()).not.toBeOnTheScreen();
});

test("Start over isn't offered on the meal card", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(threadWith("Toast and coffee"))
    .mockResolvedValue(null);
  await renderScreen();

  await userEvent.press(await screen.findByRole("button", { name: "Done" }));

  await screen.findByText("Breakfast");
  expect(startOver()).not.toBeOnTheScreen();
});

test("Start over while the AI reads the words lets you log the meal again at once", async () => {
  jest.mocked(parseLogThread).mockReturnValue(new Promise(() => {}));
  jest
    .mocked(getOpenThread)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({
      ...threadWith("Toast and coffee"),
      parseStatus: "pending",
    })
    .mockResolvedValue(null);
  await renderScreen();
  await say("Toast and coffee");
  expect(await screen.findByLabelText("Reading your words")).toBeOnTheScreen();

  await userEvent.press(screen.getByRole("button", { name: "Start over" }));
  await screen.findByText("Tap the mic and say it in one sentence");
  await say("Soup");

  expect(sentMessages().at(-1)).toMatchObject({ text: "Soup" });
  expect(sentMessages().at(-1)?.threadId).not.toBe(sentMessages()[0].threadId);
});

test("a Start over that failed says so, and keeps the thread", async () => {
  jest.mocked(abandonLogThread).mockRejectedValue(new Error("offline"));
  jest.mocked(getOpenThread).mockResolvedValue(threadWith("Toast and coffee"));
  await renderScreen();

  await userEvent.press(
    await screen.findByRole("button", { name: "Start over" }),
  );

  expect(
    await screen.findByText("Couldn't start over. Tap Start over again."),
  ).toBeOnTheScreen();
  expect(screen.getByText("Toast and coffee")).toBeOnTheScreen();
});

test("after the 5th Add more, the log is full: the input row hides and Done stays", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValue(threadWith("Toast", "a", "b", "c", "d", "e"));
  await renderScreen();

  expect(
    await screen.findByText(
      "This log is full. Tap Done, then log the rest as a new meal.",
    ),
  ).toBeOnTheScreen();
  expect(
    screen.queryByPlaceholderText("Two eggs and toast…"),
  ).not.toBeOnTheScreen();
  expect(
    screen.queryByText("Type or speak below to add more."),
  ).not.toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Done" })).toBeOnTheScreen();
});

test("up to the 5th Add more, more can be added", async () => {
  jest
    .mocked(getOpenThread)
    .mockResolvedValue(threadWith("Toast", "a", "b", "c", "d"));
  await renderScreen();

  expect(
    await screen.findByText("Type or speak below to add more."),
  ).toBeOnTheScreen();
  expect(field()).toBeOnTheScreen();
});

describe("a log pinned to a day", () => {
  // Today is Saturday 19 December 2026.
  const openedForThursday = "/meal-logger?day=2026-12-17";
  const openingLine = "Logging a meal for Thursday, December 17";
  // The one open thread, as the database keeps it.
  let open: OpenThread | null;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 11, 19, 21, 0) });
    open = null;
    jest.mocked(getOpenThread).mockImplementation(async () => open);
    jest.mocked(sendLogMessage).mockImplementation(async (message) => {
      open ??= {
        ...threadWith(message.text),
        id: message.threadId,
        pinnedDay: message.pinnedDay,
        replacedMealId: message.replacedMealId,
      };
    });
    jest.mocked(abandonLogThread).mockImplementation(async () => {
      open = null;
    });
    jest.mocked(finishLogThread).mockImplementation(async () => {
      open = null;
    });
  });

  const unfinished = () => screen.queryByText("You have an unfinished meal");

  test("opens with its day, and pins the thread to it", async () => {
    await renderFor(openedForThursday);

    expect(await screen.findByText(openingLine)).toBeOnTheScreen();
    expect(screen.getByText("What did you eat?")).toBeOnTheScreen();
    expect(
      screen.getByText("Thursday, December 17 · new meal"),
    ).toBeOnTheScreen();

    await say("Pasta");

    expect(await screen.findByText("Pasta")).toBeOnTheScreen();
    expect(screen.getByText(openingLine)).toBeOnTheScreen();
    expect(sentMessages()).toEqual([
      expect.objectContaining({ text: "Pasta", pinnedDay: "2026-12-17" }),
    ]);
    // Its own thread isn't an unfinished meal in its way.
    expect(unfinished()).toBeNull();
  });

  test("pinned to today, it opens as any other log", async () => {
    await renderFor("/meal-logger?day=2026-12-19");

    expect(await screen.findByText("Today · new meal")).toBeOnTheScreen();
    expect(screen.queryByText(/^Logging a meal for/)).toBeNull();
    await say("Pasta");

    expect(sentMessages()[0].pinnedDay).toBe("2026-12-19");
  });

  test("a pinned thread reopened from anywhere still says its day", async () => {
    open = { ...threadWith("Pasta"), pinnedDay: "2026-12-17" };
    await renderFor("/meal-logger");

    expect(await screen.findByText(openingLine)).toBeOnTheScreen();
    expect(unfinished()).toBeNull();
  });

  test("with everything stated, still shows the day it lands on before Done", async () => {
    const stated: ParseOutput = {
      ...allStated,
      eatenAt: { ...allStated.eatenAt, label: "Thu · Evening" },
    };
    open = { ...guessingThread([], stated), pinnedDay: "2026-12-17" };
    await renderFor("/meal-logger");

    expect(await screen.findByText("Thu · Evening")).toBeOnTheScreen();
    expect(screen.getByText("Here's what I understood:")).toBeOnTheScreen();
    // Nothing to keep or drop, so Done is there at once.
    expect(doneButton()).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Lock info" })).toBeNull();
  });

  test("after Add more, shows when it was eaten again only if that changed", async () => {
    const at = (label: string): ParseOutput => ({
      ...allStated,
      eatenAt: { ...allStated.eatenAt, label },
    });
    const twice = (second: string): OpenThread => ({
      ...threadWith("Toast", "and jam"),
      pinnedDay: "2026-12-17",
      parses: [
        {
          id: "parse-1",
          messageId: "message-0",
          output: at("Thu · Evening"),
          isActive: false,
        },
        {
          id: "parse-2",
          messageId: "message-1",
          output: at(second),
          isActive: true,
        },
      ],
    });
    open = twice("Thu · Evening");
    const view = await renderFor("/meal-logger");
    expect(await screen.findAllByText("Thu · Evening")).toHaveLength(1);
    expect(screen.getAllByText("Here's what I understood:")).toHaveLength(1);
    await view.unmount();

    open = twice("Thu · 20:00");
    await renderFor("/meal-logger");
    expect(await screen.findByText("Thu · 20:00")).toBeOnTheScreen();
    expect(screen.getByText("Thu · Evening")).toBeOnTheScreen();
  });

  test("Continue keeps the unfinished meal, on its own day", async () => {
    open = threadWith("Soup");
    await renderFor(openedForThursday);

    expect(
      await screen.findByText("You have an unfinished meal"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Continue it, or start over?")).toBeOnTheScreen();
    await press("Continue");

    expect(unfinished()).toBeNull();
    expect(screen.getByText("Soup")).toBeOnTheScreen();
    expect(screen.queryByText(openingLine)).toBeNull();
    expect(abandonLogThread).not.toHaveBeenCalled();

    // Logged today; the next one is too.
    await press("Done");
    await press("Log another meal");
    expect(await screen.findByText("Today · new meal")).toBeOnTheScreen();
  });

  test("Start over abandons the unfinished meal and starts the pinned one", async () => {
    open = threadWith("Soup");
    await renderFor(openedForThursday);
    await screen.findByText("You have an unfinished meal");

    await press("Start over");

    expect(await screen.findByText(openingLine)).toBeOnTheScreen();
    expect(abandonLogThread).toHaveBeenCalledWith("thread-1");
    expect(screen.queryByText("Soup")).toBeNull();
    await say("Pasta");
    expect(await screen.findByText("Pasta")).toBeOnTheScreen();
    expect(sentMessages()[0].pinnedDay).toBe("2026-12-17");
    expect(unfinished()).toBeNull();
  });

  test("a Start over that can't be saved says so, and tries again", async () => {
    open = threadWith("Soup");
    jest.mocked(abandonLogThread).mockRejectedValueOnce(new Error("offline"));
    await renderFor(openedForThursday);
    await screen.findByText("You have an unfinished meal");

    await press("Start over");
    expect(await screen.findByText("Couldn't save")).toBeOnTheScreen();
    expect(
      screen.getByText("Check your internet connection and try again."),
    ).toBeOnTheScreen();
    await press("Try again");

    expect(await screen.findByText(openingLine)).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't save")).toBeNull();
  });

  test("starting a pinned log over keeps its day", async () => {
    open = { ...threadWith("Pasta"), pinnedDay: "2026-12-17" };
    await renderFor("/meal-logger");
    await screen.findByText("Pasta");

    await press("Start over");

    expect(
      await screen.findByText("Tap the mic and say it in one sentence"),
    ).toBeOnTheScreen();
    expect(screen.getByText(openingLine)).toBeOnTheScreen();
  });

  const refusal =
    "A meal can't be logged for Saturday, December 12: only today and the 6 days before can change.";

  test("a day outside the week to log says so, and starts nothing", async () => {
    await renderFor("/meal-logger?day=2026-12-12");

    expect(await screen.findByText(refusal)).toBeOnTheScreen();
    expect(screen.queryByPlaceholderText("Two eggs and toast…")).toBeNull();
    expect(screen.getByRole("button", { name: "Go back" })).toBeOnTheScreen();
  });

  test("a day outside the week to log leaves the unfinished meal alone", async () => {
    open = threadWith("Soup");
    await renderFor("/meal-logger?day=2026-12-12");

    expect(await screen.findByText(refusal)).toBeOnTheScreen();
    expect(unfinished()).toBeNull();
    expect(abandonLogThread).not.toHaveBeenCalled();
  });

  test("a day that leaves the week while the screen is open can't be logged anymore", async () => {
    await renderFor("/meal-logger?day=2026-12-13");
    expect(
      await screen.findByText("Logging a meal for Sunday, December 13"),
    ).toBeOnTheScreen();

    jest.setSystemTime(new Date(2026, 11, 20, 0, 1));
    await act(() => {
      jest.advanceTimersByTime(60_000);
    });

    expect(
      screen.getByText(
        "A meal can't be logged for Sunday, December 13: only today and the 6 days before can change.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByPlaceholderText("Two eggs and toast…")).toBeNull();
  });

  test("Log another meal keeps a past day", async () => {
    await renderFor(openedForThursday);
    await say("Pasta");
    await press("Done");
    await press("Log another meal");

    expect(await screen.findByText(openingLine)).toBeOnTheScreen();
    await say("Rice");
    expect(sentMessages()[1].pinnedDay).toBe("2026-12-17");
  });

  test("Log another meal after one pinned to today leaves the day to the words", async () => {
    await renderFor("/meal-logger?day=2026-12-19");
    await say("Pasta");
    await press("Done");
    await press("Log another meal");
    await screen.findByText("Today · new meal");
    await say("Last night I had pizza");

    expect(sentMessages()[1].pinnedDay).toBeNull();
  });

  test("names the day by the log's own timezone, not the phone's", async () => {
    // Already the 20th on Kiritimati, 14 hours ahead of UTC.
    jest.setSystemTime(new Date("2026-12-19T12:00Z"));
    open = {
      ...threadWith("Pasta"),
      timezone: "Pacific/Kiritimati",
      pinnedDay: "2026-12-19",
    };
    await renderFor("/meal-logger");

    expect(
      await screen.findByText("Logging a meal for Saturday, December 19"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Saturday, December 19 · new meal"),
    ).toBeOnTheScreen();
  });

  test("Done on a day that left the week to log says why, and starts over on today", async () => {
    open = { ...threadWith("Pasta"), pinnedDay: "2026-12-12" };
    jest.mocked(finishLogThread).mockRejectedValue(new Error("refused"));
    await renderFor("/meal-logger");

    await press("Done");
    expect(
      await screen.findByText(
        "This day is more than a week ago, so its meals can't change. Tap Start over.",
      ),
    ).toBeOnTheScreen();
    await press("Start over");

    expect(await screen.findByText("Today · new meal")).toBeOnTheScreen();
  });
});

describe("a log that replaces a meal", () => {
  // Today is Saturday 19 December 2026, in Athens too.
  const replacingLunch = "/meal-logger?day=2026-12-17&replace=lunch";
  const openingLine =
    "Replacing Lunch, eaten Thursday, December 17 · 13:00 · at work · with colleagues";
  let lunch: LoggedMeal;
  let open: OpenThread | null;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date("2026-12-19T12:00Z") });
    lunch = {
      ...breakfast,
      id: "lunch",
      name: "Lunch",
      day: "2026-12-17",
      time: "13:00",
      place: "At work",
      company: "With colleagues",
    };
    open = null;
    jest
      .mocked(getLoggedMeal)
      .mockImplementation(async (id) => (id === "lunch" ? lunch : breakfast));
    jest.mocked(getOpenThread).mockImplementation(async () => open);
    jest.mocked(sendLogMessage).mockImplementation(async (message) => {
      open ??= {
        ...threadWith(message.text),
        id: message.threadId,
        timezone: message.timezone,
        pinnedDay: message.pinnedDay,
        replacedMealId: message.replacedMealId,
      };
    });
    jest.mocked(abandonLogThread).mockImplementation(async () => {
      open = null;
    });
    jest.mocked(finishLogThread).mockImplementation(async () => {
      open = null;
    });
  });

  const replacement = (): OpenThread => ({
    ...threadWith("Pasta"),
    timezone: "Europe/Athens",
    pinnedDay: "2026-12-17",
    replacedMealId: "lunch",
  });

  test("opens saying what it replaces, on that meal's day and clock", async () => {
    lunch = { ...lunch, timezone: "Asia/Tokyo" };
    await renderFor(replacingLunch);

    expect(await screen.findByText(openingLine)).toBeOnTheScreen();
    expect(
      screen.getByText("Thursday, December 17 · new meal"),
    ).toBeOnTheScreen();

    await say("Pasta");

    expect(await screen.findByText("Pasta")).toBeOnTheScreen();
    expect(screen.getByText(openingLine)).toBeOnTheScreen();
    expect(sentMessages()).toEqual([
      expect.objectContaining({
        text: "Pasta",
        pinnedDay: "2026-12-17",
        replacedMealId: "lunch",
        timezone: "Asia/Tokyo",
      }),
    ]);
  });

  test("names only what the old meal had, its time as it was given", async () => {
    lunch = {
      ...lunch,
      partOfDay: "lateNight",
      time: "23:30",
      place: "Nikos's place",
      company: null,
    };
    await renderFor(replacingLunch);

    expect(
      await screen.findByText(
        "Replacing Lunch, eaten Thursday, December 17 · Late night · Nikos's place",
      ),
    ).toBeOnTheScreen();
  });

  test("reopened from anywhere, still says so, even if the old meal was removed", async () => {
    open = replacement();
    lunch = { ...lunch, isRemoved: true };
    await renderFor("/meal-logger");

    expect(await screen.findByText(openingLine)).toBeOnTheScreen();
    expect(screen.queryByText("You have an unfinished meal")).toBeNull();
  });

  test("asks about an unfinished meal first, and Start over begins the replacement", async () => {
    open = threadWith("Soup");
    await renderFor(replacingLunch);

    expect(
      await screen.findByText("You have an unfinished meal"),
    ).toBeOnTheScreen();
    await press("Start over");

    expect(await screen.findByText(openingLine)).toBeOnTheScreen();
    await say("Pasta");
    expect(sentMessages()[0].replacedMealId).toBe("lunch");
  });

  test("Continue leaves the unfinished meal a log of its own", async () => {
    open = threadWith("Soup");
    await renderFor(replacingLunch);
    await press("Continue");

    expect(screen.getByText("Soup")).toBeOnTheScreen();
    expect(screen.queryByText(openingLine)).toBeNull();
    await press("Start over");
    await screen.findByText("Tap the mic and say it in one sentence");
    await say("Rice");

    expect(sentMessages()[0]).toMatchObject({
      pinnedDay: null,
      replacedMealId: null,
    });
  });

  test("started over, it still replaces the meal", async () => {
    open = replacement();
    await renderFor("/meal-logger");
    await screen.findByText("Pasta");

    await press("Start over");
    await screen.findByText("Tap the mic and say it in one sentence");
    expect(screen.getByText(openingLine)).toBeOnTheScreen();
    await say("Rice");

    expect(sentMessages()[0]).toMatchObject({
      text: "Rice",
      pinnedDay: "2026-12-17",
      replacedMealId: "lunch",
    });
  });

  test("started over once the old meal is gone, it's a log for the day", async () => {
    open = replacement();
    await renderFor("/meal-logger");
    await screen.findByText("Pasta");
    lunch = { ...lunch, isRemoved: true };

    await press("Start over");

    expect(
      await screen.findByText("Logging a meal for Thursday, December 17"),
    ).toBeOnTheScreen();
    await say("Rice");
    expect(sentMessages()[0]).toMatchObject({
      pinnedDay: "2026-12-17",
      replacedMealId: null,
    });
  });

  test("the next meal after Done replaces nothing", async () => {
    open = replacement();
    await renderFor("/meal-logger");

    await press("Done");
    await press("Log another meal");

    expect(
      await screen.findByText("Logging a meal for Thursday, December 17"),
    ).toBeOnTheScreen();
    await say("Rice");
    expect(sentMessages()[0].replacedMealId).toBeNull();
  });

  const tooLate =
    "Lunch, eaten Thursday, December 17, can't be changed: only today and the 6 days before can.";
  // As the database does: a check it makes fails.
  const refuse = Object.assign(new Error("refused"), { code: "23514" });

  test("a meal whose day left the week, on its own clock, can't be replaced", async () => {
    // Still the 23rd in Athens, the week's last day; the 24th on Kiritimati.
    jest.setSystemTime(new Date("2026-12-23T12:00Z"));
    lunch = { ...lunch, timezone: "Pacific/Kiritimati" };
    await renderFor(replacingLunch);

    expect(await screen.findByText(tooLate)).toBeOnTheScreen();
    expect(screen.queryByPlaceholderText("Two eggs and toast…")).toBeNull();
    expect(screen.getByRole("button", { name: "Go back" })).toBeOnTheScreen();
  });

  test("a meal removed elsewhere before the first words are sent is logged for its day instead", async () => {
    await renderFor(replacingLunch);
    await screen.findByText(openingLine);
    lunch = { ...lunch, isRemoved: true };
    jest.mocked(sendLogMessage).mockRejectedValueOnce(refuse);

    await say("Pasta");

    expect(await screen.findByText("Pasta")).toBeOnTheScreen();
    expect(
      screen.getByText("Logging a meal for Thursday, December 17"),
    ).toBeOnTheScreen();
    expect(screen.queryByText(openingLine)).toBeNull();
    const [refused, resent] = sentMessages();
    expect(refused.replacedMealId).toBe("lunch");
    expect(resent).toEqual({ ...refused, replacedMealId: null });
  });

  test("a refused replacement whose day left the week says why, without a Retry", async () => {
    await renderFor(replacingLunch);
    await screen.findByText(openingLine);
    // The database's clock is ahead of the phone's.
    jest.mocked(sendLogMessage).mockRejectedValue(refuse);

    await say("Pasta");

    expect(await screen.findByText(tooLate)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(screen.getByRole("button", { name: "Go back" })).toBeOnTheScreen();
    expect(sendLogMessage).toHaveBeenCalledTimes(1);
  });

  test("a meal removed elsewhere, its day out of the week too, starts nothing", async () => {
    await renderFor(replacingLunch);
    await screen.findByText(openingLine);
    lunch = { ...lunch, isRemoved: true };
    jest.mocked(sendLogMessage).mockRejectedValue(refuse);
    // Midnight passes with the words typed: the 17th is out, in Athens too.
    await userEvent.type(field(), "Pasta");
    jest.setSystemTime(new Date("2026-12-24T12:00Z"));
    await userEvent.press(sendButton());

    expect(
      await screen.findByText(
        "A meal can't be logged for Thursday, December 17: only today and the 6 days before can change.",
      ),
    ).toBeOnTheScreen();
    expect(sendLogMessage).toHaveBeenCalledTimes(1);
  });

  test("a replacement that fails to send for another reason keeps its Retry", async () => {
    await renderFor(replacingLunch);
    await screen.findByText(openingLine);
    jest.mocked(sendLogMessage).mockRejectedValueOnce(new Error("offline"));

    await say("Pasta");
    expect(
      await screen.findByText("Couldn't save that. Tap Retry."),
    ).toBeOnTheScreen();
    await press("Retry");

    expect(await screen.findByText("Pasta")).toBeOnTheScreen();
    const [first, retry] = sentMessages();
    expect(retry).toEqual(first);
    expect(screen.getByText(openingLine)).toBeOnTheScreen();
  });

  test("says so when the old meal can't load, instead of logging a second one", async () => {
    jest.mocked(getLoggedMeal).mockRejectedValue(new Error("offline"));
    await renderFor(replacingLunch);

    expect(
      await screen.findByText("Couldn't load your meal log."),
    ).toBeOnTheScreen();
    expect(screen.queryByPlaceholderText("Two eggs and toast…")).toBeNull();
  });
});

describe("a log whose words point more than a week back", () => {
  const dayQuestion: ParseOutput["questions"][number] = {
    key: "eaten-at-day",
    text: "A meal can't be logged more than a week ago. When did you eat it?",
    itemKey: null,
    sets: "day",
    answers: ["0", "1", "2", "3", "4", "5", "6"],
  };
  const tooOld: ParseOutput = {
    ...allStated,
    eatenAt: { ...allStated.eatenAt, daysAgo: 10 },
    questions: [dayQuestion],
  };
  // Started in Athens on Saturday 19 December 2026.
  const startedOnSaturday = (
    choices: OpenThread["choices"] = [],
    output = tooOld,
  ): OpenThread => ({
    ...askingThread(choices, output),
    timezone: "Europe/Athens",
    startDay: "2026-12-19",
  });
  const openAt = async (now: string, thread: OpenThread) => {
    jest.useFakeTimers({ now: new Date(now) });
    jest.mocked(getOpenThread).mockResolvedValue(thread);
    await renderScreen();
    await screen.findByText("Start over");
  };
  const days = () =>
    screen
      .getAllByRole("button", { name: /day$/ })
      .map((button) => button.props.accessibilityLabel);

  test("asks which day, by name, and saves the one tapped", async () => {
    await openAt("2026-12-19T21:00+02:00", startedOnSaturday());

    expect(await screen.findByText(dayQuestion.text)).toBeOnTheScreen();
    expect(days()).toEqual([
      "Today",
      "Yesterday",
      "Thursday",
      "Wednesday",
      "Tuesday",
      "Monday",
      "Sunday",
    ]);
    // Without a day, Done would refuse the meal.
    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();

    await press("Thursday");

    expect(savedChoices()).toEqual([
      [
        expect.objectContaining({
          kind: "answer",
          targetKey: "eaten-at-day",
          value: "2",
        }),
      ],
    ]);
  });

  test("after midnight, names the same days from the new today, without the one that left the week", async () => {
    await openAt("2026-12-20T00:10+02:00", startedOnSaturday());

    await screen.findByText(dayQuestion.text);
    expect(days()).toEqual([
      "Yesterday",
      "Friday",
      "Thursday",
      "Wednesday",
      "Tuesday",
      "Monday",
    ]);

    await press("Yesterday");

    // Saturday, the day the log was started.
    expect(savedChoices()[0][0].value).toBe("0");
  });

  test("goes by the log's timezone, not the phone's", async () => {
    // Already the 20th on Kiritimati, 14 hours ahead of UTC.
    await openAt("2026-12-19T12:00Z", {
      ...startedOnSaturday(),
      timezone: "Pacific/Kiritimati",
    });

    await screen.findByText(dayQuestion.text);
    expect(days()[0]).toBe("Yesterday");
  });

  test("an answer given before midnight keeps its day", async () => {
    await openAt(
      "2026-12-20T00:10+02:00",
      startedOnSaturday([answered("eaten-at-day", "0")]),
    );

    expect(await screen.findByText("Yesterday")).toBeOnTheScreen();
  });

  test("a log too old for any of its days says so", async () => {
    await openAt("2026-12-26T09:00+02:00", startedOnSaturday());

    expect(
      await screen.findByText(
        "This log was started more than a week ago, so it can't be finished. Tap Start over.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryAllByRole("button", { name: /day$/ })).toEqual([]);
  });

  const leftTheWeek =
    "This meal was eaten more than a week ago, so it can't be logged anymore. Tap Start over.";
  const tryAgain = "Couldn't finish the log. Tap Done to try again.";
  const eaten = (daysAgo: number): ParseOutput => ({
    ...allStated,
    eatenAt: { ...allStated.eatenAt, daysAgo },
  });

  test.each([
    ["words", startedOnSaturday([], eaten(3)), leftTheWeek],
    ["words still in the week", startedOnSaturday([], eaten(2)), tryAgain],
    [
      "day answer",
      startedOnSaturday([answered("eaten-at-day", "3")]),
      leftTheWeek,
    ],
    [
      "day answer still in the week",
      startedOnSaturday([answered("eaten-at-day", "2")]),
      tryAgain,
    ],
  ])(
    "4 days on, a refused Done says why, going by the %s",
    async (_, thread, message) => {
      jest.mocked(finishLogThread).mockRejectedValue(new Error("refused"));
      await openAt("2026-12-23T09:00+02:00", thread);

      await press("Done");

      expect(await screen.findByText(message)).toBeOnTheScreen();
    },
  );

  test("the meal card names the day answered beside the guessed time", async () => {
    jest.mocked(getLoggedMeal).mockResolvedValue({
      ...breakfast,
      context: [
        {
          key: "eaten-at",
          kind: "eatenAt",
          label: "At 21:00",
          status: "inferred",
        },
      ],
      questions: [dayQuestion],
      replies: [{ targetKey: "eaten-at-day", value: "0" }],
    });
    await openAt(
      "2026-12-19T21:00+02:00",
      startedOnSaturday([answered("eaten-at-day", "0")]),
    );

    await press("Done");

    expect(
      await screen.findByLabelText("At 21:00, Saturday"),
    ).toBeOnTheScreen();
  });
});
