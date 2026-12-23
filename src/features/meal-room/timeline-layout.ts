// The Meal Room's timeline (spec #38, Timeline layout). Minutes count from
// midnight; every y is in pixels from the timeline's top.
const DAY = 24 * 60;
const BAND = 120;
// Pixels per minute: a 2-hour band is 44 high when nothing stretches it.
const SCALE = 44 / BAND;
// Between two groups of cards.
const GAP = 10;
// Room above the first line, and for the hour label below the last.
const TOP = 10;
const BOTTOM = 18;

export type Group<Entry> = { minute: number; entries: Entry[] };

// Entries at the same minute share a dot. They arrive in time order.
export function groupByMinute<Entry extends { minute: number }>(
  entries: Entry[],
): Group<Entry>[] {
  const groups: Group<Entry>[] = [];
  for (const entry of entries) {
    const last = groups.at(-1);
    if (last?.minute === entry.minute) last.entries.push(entry);
    else groups.push({ minute: entry.minute, entries: [entry] });
  }
  return groups;
}

type Anchor = { minute: number; y: number };

// Each group sits where the time scale puts it, or just below the one above
// when their cards need more room. The axis bends to follow, so a group's
// centre is always level with its time. Needs at least one group.
export function layoutTimeline(groups: { minute: number; height: number }[]): {
  // Each group's centre, in the groups' order.
  centres: number[];
  // The 2-hour lines, one empty band around the groups on each side.
  lines: Anchor[];
  height: number;
} {
  const bandStart = (minute: number) => Math.floor(minute / BAND) * BAND;
  const start = Math.max(0, bandStart(groups[0].minute) - BAND);
  const end = Math.min(DAY, bandStart(groups.at(-1)!.minute) + 2 * BAND);

  const anchors: Anchor[] = [{ minute: start, y: TOP }];
  const onScale = (minute: number) => {
    const above = anchors.at(-1)!;
    return above.y + (minute - above.minute) * SCALE;
  };
  // Where the cards above end. At first, no gap is owed above the first group.
  let bottom = TOP - GAP;
  for (const { minute, height } of groups) {
    const y = Math.max(onScale(minute), bottom + GAP + height / 2);
    anchors.push({ minute, y });
    bottom = y + height / 2;
  }
  const centres = anchors.slice(1).map((anchor) => anchor.y);
  anchors.push({ minute: end, y: Math.max(onScale(end), bottom + GAP) });

  const lines: Anchor[] = [];
  for (let minute = start; minute <= end; minute += BAND) {
    lines.push({ minute, y: yAt(anchors, minute) });
  }
  return { centres, lines, height: anchors.at(-1)!.y + BOTTOM };
}

// Between two anchors, time runs evenly.
function yAt(anchors: Anchor[], minute: number): number {
  const i = Math.max(
    1,
    anchors.findIndex((anchor) => minute <= anchor.minute),
  );
  const [above, below] = [anchors[i - 1], anchors[i]];
  if (above.minute === below.minute) return below.y;
  const share = (minute - above.minute) / (below.minute - above.minute);
  return above.y + share * (below.y - above.y);
}
