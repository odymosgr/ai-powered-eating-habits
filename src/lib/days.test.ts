import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";

import { startOfDay, useToday } from "./days";

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test("starts a day at local midnight", () => {
  expect(startOfDay("2026-11-18")).toEqual(new Date(2026, 10, 18));
});

test("follows the date when the app returns to the foreground", async () => {
  jest.useFakeTimers({ now: new Date(2026, 10, 18, 23, 59) });
  let onAppStateChange: (state: AppStateStatus) => void = () => {};
  jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((_type, listener) => {
      onAppStateChange = listener;
      return { remove: jest.fn() };
    });

  const { result } = await renderHook(() => useToday());
  expect(result.current).toBe("2026-11-18");

  jest.setSystemTime(new Date(2026, 10, 19, 8, 0));
  await act(() => onAppStateChange("active"));

  expect(result.current).toBe("2026-11-19");
});

test("follows the date past midnight while the app stays open", async () => {
  jest.useFakeTimers({ now: new Date(2026, 10, 18, 23, 59, 30) });

  const { result } = await renderHook(() => useToday());
  expect(result.current).toBe("2026-11-18");

  await act(() => {
    jest.advanceTimersByTime(60_000);
  });

  expect(result.current).toBe("2026-11-19");
});

test("says today in the timezone given", async () => {
  // Midnight has passed in Athens and Tokyo, not in New York.
  jest.useFakeTimers({ now: new Date("2026-11-18T22:30:00Z") });

  const inZone = async (timezone: string) =>
    (await renderHook(() => useToday(timezone))).result.current;

  expect(await inZone("Europe/Athens")).toBe("2026-11-19");
  expect(await inZone("America/New_York")).toBe("2026-11-18");
});
