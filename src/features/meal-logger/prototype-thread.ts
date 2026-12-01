// PROTOTYPE, throwaway: a fake log thread with canned parses, no database or LLM.
import { useState } from "react";

export type Step =
  | "say"
  | "parsing"
  | "guesses"
  | "questions"
  | "confirm"
  | "finalizing"
  | "result";

export type Chip = {
  id: string;
  label: string;
  kind: "stated" | "guess";
  // The meal item it belongs to, or "context" for where, when, who, how.
  group: string;
  dropped: boolean;
  locked: boolean;
};

export type Question = {
  id: string;
  text: string;
  // The meal item or "context" group its answer joins on the result card.
  group: string;
  answers: string[];
  answer: string | null;
  skipped: boolean;
};

export type ThreadEvent =
  | { type: "user"; text: string }
  | { type: "guesses"; chipIds: string[] }
  | { type: "question"; questionId: string }
  | { type: "confirm" }
  | { type: "result" };

export type Result = {
  title: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  comment: string;
};

export const SAMPLE_WORDS = "Two eggs and two slices of toast this morning";
export const SAMPLE_MORE = "Oh, and a coffee";

const COMMENTS = [
  "Good job on logging your meal!",
  "Logged! Every meal you log teaches us more about your habits.",
  "Nice, that's one more meal on the map. Keep it up!",
];

type ChipSeed = Omit<Chip, "dropped" | "locked">;
type QuestionSeed = Omit<Question, "answer" | "skipped">;

const PARSES: { chips: ChipSeed[]; questions: QuestionSeed[] }[] = [
  {
    chips: [
      { id: "eggs", label: "2 eggs", kind: "stated", group: "eggs" },
      {
        id: "toast",
        label: "2 slices of toast",
        kind: "stated",
        group: "toast",
      },
      { id: "butter", label: "Butter", kind: "guess", group: "toast" },
      { id: "home", label: "At home", kind: "guess", group: "context" },
      { id: "time", label: "Morning, ~08:00", kind: "guess", group: "context" },
    ],
    questions: [
      {
        id: "cooked",
        text: "How were the eggs cooked?",
        group: "eggs",
        answers: ["Boiled", "Fried", "Poached", "Scrambled"],
      },
      {
        id: "bread",
        text: "What bread was the toast?",
        group: "toast",
        answers: ["White", "Whole-grain", "Sourdough"],
      },
      {
        id: "company",
        text: "Who were you with?",
        group: "context",
        answers: ["Alone", "Family", "Friends", "Colleagues"],
      },
    ],
  },
  {
    chips: [
      { id: "coffee", label: "1 coffee", kind: "stated", group: "coffee" },
      { id: "milk", label: "With milk", kind: "guess", group: "coffee" },
    ],
    questions: [],
  },
];

const PARSE_MS = 1200;
const FINALIZE_MS = 1000;

export function useFakeThread() {
  const [step, setStep] = useState<Step>("say");
  const [chips, setChips] = useState<Chip[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [events, setEvents] = useState<ThreadEvent[]>([]);
  const [parseCount, setParseCount] = useState(0);
  const [comment, setComment] = useState(COMMENTS[0]);

  const openQuestion = questions.find((q) => !q.answer && !q.skipped) ?? null;

  function goNext(nextChips: Chip[], nextQuestions: Question[]) {
    const pendingGuesses = nextChips.filter(
      (c) => c.kind === "guess" && !c.locked && !c.dropped,
    );
    const pendingQuestion = nextQuestions.find((q) => !q.answer && !q.skipped);
    if (pendingGuesses.length > 0) {
      setStep("guesses");
      setEvents((e) => [
        ...e,
        { type: "guesses", chipIds: pendingGuesses.map((c) => c.id) },
      ]);
    } else if (pendingQuestion) {
      setStep("questions");
      setEvents((e) => [
        ...e,
        { type: "question", questionId: pendingQuestion.id },
      ]);
    } else {
      setStep("confirm");
      setEvents((e) => [...e, { type: "confirm" }]);
    }
  }

  function send(text: string) {
    const words = text.trim();
    if (!words) return;
    setEvents((e) => [...e, { type: "user", text: words }]);
    setStep("parsing");
    const parse = parseCount < PARSES.length ? PARSES[parseCount] : null;
    setParseCount((n) => n + 1);
    setTimeout(() => {
      const nextChips = [
        ...chips,
        ...(parse?.chips ?? []).map((c) => ({
          ...c,
          dropped: false,
          locked: c.kind === "stated",
        })),
      ];
      const nextQuestions = [
        ...questions,
        ...(parse?.questions ?? []).map((q) => ({
          ...q,
          answer: null,
          skipped: false,
        })),
      ];
      setChips(nextChips);
      setQuestions(nextQuestions);
      goNext(nextChips, nextQuestions);
    }, PARSE_MS);
  }

  function toggleDrop(id: string) {
    setChips((cs) =>
      cs.map((c) => (c.id === id ? { ...c, dropped: !c.dropped } : c)),
    );
  }

  function lockInfo() {
    const nextChips = chips.map((c) =>
      c.kind === "guess" && !c.dropped ? { ...c, locked: true } : c,
    );
    setChips(nextChips);
    goNext(nextChips, questions);
  }

  function answer(questionId: string, value: string | null) {
    const nextQuestions = questions.map((q) =>
      q.id === questionId
        ? { ...q, answer: value, skipped: value === null }
        : q,
    );
    setQuestions(nextQuestions);
    goNext(chips, nextQuestions);
  }

  function addMore() {
    setStep("say");
  }

  function done() {
    setChips((cs) =>
      cs.map((c) =>
        c.kind === "guess" && !c.dropped ? { ...c, locked: true } : c,
      ),
    );
    setQuestions((qs) =>
      qs.map((q) => (q.answer || q.skipped ? q : { ...q, skipped: true })),
    );
    setComment(COMMENTS[Math.floor(Math.random() * COMMENTS.length)]);
    setStep("finalizing");
    setTimeout(() => {
      setStep("result");
      setEvents((e) => [...e, { type: "result" }]);
    }, FINALIZE_MS);
  }

  function startOver() {
    setStep("say");
    setChips([]);
    setQuestions([]);
    setEvents([]);
    setParseCount(0);
  }

  const kept = (id: string) => chips.some((c) => c.id === id && !c.dropped);
  const cooked = questions.find((q) => q.id === "cooked")?.answer;
  let kcal = 300;
  if (kept("butter")) kcal += 70;
  if (cooked === "Fried" || cooked === "Scrambled") kcal += 40;
  if (kept("coffee")) kcal += kept("milk") ? 40 : 5;
  const result: Result = {
    title: "Breakfast",
    kcal,
    protein: kept("coffee") && kept("milk") ? 22 : 20,
    carbs: 28,
    fat: Math.round((kcal - 20 * 4 - 28 * 4) / 9),
    comment,
  };

  return {
    step,
    chips,
    questions,
    events,
    openQuestion,
    result,
    send,
    toggleDrop,
    lockInfo,
    answer,
    addMore,
    done,
    startOver,
  };
}

export type FakeThread = ReturnType<typeof useFakeThread>;
