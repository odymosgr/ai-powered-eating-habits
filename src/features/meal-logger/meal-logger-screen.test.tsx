import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, userEvent } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import {
  getOpenThread,
  type OpenThread,
  sendLogMessage,
} from "@/lib/data/meal-log";

import { MealLoggerScreen } from "./meal-logger-screen";

// A factory, so Jest never loads the real module: it needs Supabase's keys.
jest.mock("@/lib/data/meal-log", () => ({
  getOpenThread: jest.fn(),
  sendLogMessage: jest.fn(),
}));

afterEach(() => jest.clearAllMocks());

const phone = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function renderScreen() {
  // With gcTime Infinity, TanStack schedules no cleanup timer to outlive the test.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await render(
    <SafeAreaProvider initialMetrics={phone}>
      <QueryClientProvider client={queryClient}>
        <MealLoggerScreen />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
}

const field = () => screen.getByPlaceholderText("Two eggs and toast…");
const sendButton = () => screen.getByRole("button", { name: "Send" });
const sentMessages = () =>
  jest.mocked(sendLogMessage).mock.calls.map(([message]) => message);

function threadWith(...texts: string[]): OpenThread {
  return {
    id: "thread-1",
    messages: texts.map((text, i) => ({ id: `message-${i}`, text })),
  };
}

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
    messages: [
      { id: "message-1", text: "Two eggs and toast" },
      { id: "message-2", text: "and a coffee" },
    ],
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
    await screen.findByText("Couldn't save that. Try again."),
  ).toBeOnTheScreen();
  expect(field()).toHaveDisplayValue("Two eggs and toast");

  await userEvent.press(sendButton());

  expect(await screen.findByText("Two eggs and toast")).toBeOnTheScreen();
  const [first, retry] = sentMessages();
  expect(retry).toEqual(first);
});

// The first try may have landed with only its reply lost, starting the thread.
test("a failed send retried with edited words keeps its thread", async () => {
  jest.mocked(getOpenThread).mockResolvedValue(null);
  jest
    .mocked(sendLogMessage)
    .mockRejectedValueOnce(new Error("Network request failed"))
    .mockResolvedValue();
  await renderScreen();

  await say("Two eggs");
  await screen.findByText("Couldn't save that. Try again.");
  await userEvent.type(field(), " and toast");
  await userEvent.press(sendButton());

  const [first, retry] = sentMessages();
  expect(retry.text).toBe("Two eggs and toast");
  expect(retry.threadId).toBe(first.threadId);
  expect(retry.messageId).not.toBe(first.messageId);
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
