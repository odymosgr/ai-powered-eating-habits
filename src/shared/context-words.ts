// Imports carry their .ts extension, which Deno requires.
import type { COMPANY, PLACES } from "./parse-output.ts";

// How the app says where a meal was eaten and with whom: `answer` replies to
// the question about it, `chip` stands on its own, as the words' own chip would.
type Words = { answer: string; chip: string };
const same = (words: string): Words => ({ answer: words, chip: words });

const CONTEXT_WORDS = {
  place: {
    home: { answer: "Home", chip: "At home" },
    work: { answer: "Work", chip: "At work" },
    restaurant: { answer: "Restaurant", chip: "At a restaurant" },
    onTheGo: same("On the go"),
    elsewhere: same("Elsewhere"),
  } satisfies Record<(typeof PLACES)[number], Words>,
  company: {
    alone: same("Alone"),
    family: { answer: "Family", chip: "With family" },
    friends: { answer: "Friends", chip: "With friends" },
    colleagues: { answer: "Colleagues", chip: "With colleagues" },
    others: { answer: "Others", chip: "With others" },
  } satisfies Record<(typeof COMPANY)[number], Words>,
};

export function contextWords(
  kind: keyof typeof CONTEXT_WORDS,
  value: string,
): Words | undefined {
  const words: Record<string, Words> = CONTEXT_WORDS[kind];
  return words[value];
}
