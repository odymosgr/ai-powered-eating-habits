// Weekly Meals' Timegrid: one even time scale for the whole week. Minutes count
// from midnight; every y is in pixels from the grid's top.
const DAY = 24 * 60;
const BAND = 120;
// Pixels per minute.
const SCALE = 0.5;
// Between two chips.
const GAP = 2;
// What the grid covers in a week with no meals.
const EMPTY_WEEK = { start: 6 * 60, end: 22 * 60 };

// Each day's meals arrive in time order. `top` is the room above the first
// line, for its hour label.
export function layoutWeekGrid(
  days: { minute: number }[][],
  { chipHeight, top }: { chipHeight: number; top: number },
): {
  // The 2-hour lines, one empty band around the week's meals on each side.
  lines: { minute: number; y: number }[];
  // Each meal's top, by day, in the days' order.
  tops: number[][];
  height: number;
} {
  const minutes = days.flat().map(({ minute }) => minute);
  const bandStart = (minute: number) => Math.floor(minute / BAND) * BAND;
  const { start, end } =
    minutes.length === 0
      ? EMPTY_WEEK
      : {
          start: Math.max(0, bandStart(Math.min(...minutes)) - BAND),
          end: Math.min(DAY, bandStart(Math.max(...minutes)) + 2 * BAND),
        };
  const yAt = (minute: number) => top + (minute - start) * SCALE;

  // A chip is centred on its time, or just below the one above when they'd
  // overlap.
  const tops = days.map((meals) => {
    let free = 0;
    return meals.map(({ minute }) => {
      const chipTop = Math.max(yAt(minute) - chipHeight / 2, free);
      free = chipTop + chipHeight + GAP;
      return chipTop;
    });
  });

  const lines = [];
  for (let minute = start; minute <= end; minute += BAND) {
    lines.push({ minute, y: yAt(minute) });
  }
  return {
    lines,
    tops,
    // The last hour label, or the lowest chip, and a little room.
    height: Math.max(
      yAt(end) + top,
      ...tops.flat().map((y) => y + chipHeight + GAP),
    ),
  };
}
