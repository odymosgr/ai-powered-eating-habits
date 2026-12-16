import { partOfDay } from "./part-of-day";

// Athens is UTC+2 in December.
test.each([
  ["04:59", "lateNight"],
  ["05:00", "morning"],
  ["10:59", "morning"],
  ["11:00", "lunchtime"],
  ["15:00", "afternoon"],
  ["18:00", "evening"],
  ["21:59", "evening"],
  ["22:00", "lateNight"],
  ["00:30", "lateNight"],
] as const)("%s is %s", (clock, expected) => {
  const eatenAt = new Date(`2026-12-16T${clock}:00+02:00`);

  expect(partOfDay(eatenAt, "Europe/Athens")).toBe(expected);
});

test("the bands follow the meal's timezone, not the phone's", () => {
  const eatenAt = new Date("2026-12-16T12:00:00Z");

  expect(partOfDay(eatenAt, "Europe/Athens")).toBe("lunchtime");
  expect(partOfDay(eatenAt, "America/New_York")).toBe("morning");
  expect(partOfDay(eatenAt, "Asia/Tokyo")).toBe("evening");
});
