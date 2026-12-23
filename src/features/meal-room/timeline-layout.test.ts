import { groupByMinute, layoutTimeline } from "./timeline-layout";

// Where each group's card stack starts and ends.
const edges = (groups: { minute: number; height: number }[]) => {
  const { centres } = layoutTimeline(groups);
  return groups.map(({ height }, i) => ({
    top: centres[i] - height / 2,
    bottom: centres[i] + height / 2,
  }));
};
const lineMinutes = (groups: { minute: number; height: number }[]) =>
  layoutTimeline(groups).lines.map((line) => line.minute);

test("one meal fits its 3 bands, unstretched, with a line every 2 hours", () => {
  const { centres, lines, height } = layoutTimeline([
    { minute: 9 * 60, height: 60 },
  ]);

  // Lines at 06:00, 08:00, 10:00 and 12:00, 44 apart from 10.
  expect(lines).toEqual([
    { minute: 360, y: 10 },
    { minute: 480, y: 54 },
    { minute: 600, y: 98 },
    { minute: 720, y: 142 },
  ]);
  // Halfway between 08:00 and 10:00.
  expect(centres).toEqual([76]);
  expect(height).toBe(160);
});

test("meals close in time never overlap: the axis stretches between them", () => {
  const groups = [
    { minute: 8 * 60, height: 60 },
    { minute: 8 * 60 + 10, height: 90 },
    { minute: 8 * 60 + 15, height: 60 },
    { minute: 20 * 60, height: 60 },
  ];
  const cards = edges(groups);

  expect(cards[0].top).toBeGreaterThanOrEqual(0);
  for (let i = 1; i < cards.length; i++) {
    expect(cards[i].top - cards[i - 1].bottom).toBeGreaterThanOrEqual(10);
  }
  expect(layoutTimeline(groups).height).toBeGreaterThan(cards[3].bottom);
});

test("a stretched axis keeps each group's centre level with its own time", () => {
  // 13:00 can't sit 1 hour (22) below 12:00: their cards need 70.
  const { centres, lines } = layoutTimeline([
    { minute: 12 * 60, height: 60 },
    { minute: 13 * 60, height: 60 },
    { minute: 14 * 60, height: 60 },
  ]);
  const lineAt = (minute: number) =>
    lines.find((line) => line.minute === minute)?.y;

  expect(centres).toEqual([54, 124, 194]);
  expect(lineAt(12 * 60)).toBe(54);
  expect(lineAt(14 * 60)).toBe(194);
});

test("lines go down the page in time order", () => {
  const { lines } = layoutTimeline([
    { minute: 7 * 60 + 50, height: 200 },
    { minute: 8 * 60 + 5, height: 200 },
    { minute: 16 * 60, height: 60 },
  ]);

  for (let i = 1; i < lines.length; i++) {
    expect(lines[i].y).toBeGreaterThan(lines[i - 1].y);
  }
});

test("the bands stay within 00:00 and 24:00", () => {
  expect(lineMinutes([{ minute: 0, height: 60 }])).toEqual([0, 120, 240]);
  expect(lineMinutes([{ minute: 23 * 60 + 59, height: 60 }])).toEqual([
    1200, 1320, 1440,
  ]);
  expect(edges([{ minute: 0, height: 60 }])[0].top).toBeGreaterThanOrEqual(0);
  const late = layoutTimeline([{ minute: 23 * 60 + 59, height: 200 }]);
  expect(late.height).toBeGreaterThanOrEqual(late.centres[0] + 100);
});

test("meals at the same minute form one group, in their given order", () => {
  const eggs = { id: "eggs", minute: 480 };
  const coffee = { id: "coffee", minute: 480 };
  const lunch = { id: "lunch", minute: 780 };

  expect(groupByMinute([eggs, coffee, lunch])).toEqual([
    { minute: 480, entries: [eggs, coffee] },
    { minute: 780, entries: [lunch] },
  ]);
});
