import type { ParseOutput } from "./parse-output";
import { contextLabel } from "./replaced-meal";

type Choices = Parameters<typeof contextLabel>[2];

const guessedHome: ParseOutput["context"][number] = {
  key: "place",
  kind: "place",
  label: "At home",
  status: "inferred",
};
const where: ParseOutput["questions"][number] = {
  key: "where",
  text: "Where did you eat?",
  itemKey: null,
  sets: "place",
  answers: ["home", "work", "restaurant", "onTheGo", "elsewhere"],
};
const choice = (kind: string, targetKey: string, value: string | null = null) =>
  ({ kind, targetKey, value }) satisfies Choices[number];

const place = (
  choices: Choices,
  context = [guessedHome],
  questions = [where],
) => contextLabel("place", { context, questions }, choices);

test("an answer beats the guess, the latest one last", () => {
  expect(
    place([
      choice("answer", "where", "restaurant"),
      choice("answer", "where", "work"),
    ]),
  ).toBe("At work");
});

test("a guess kept stands when the question is skipped", () => {
  expect(place([choice("lock", "place"), choice("skip", "where")])).toBe(
    "At home",
  );
});

test("a dropped guess says nothing", () => {
  expect(place([choice("drop", "place"), choice("skip", "where")])).toBeNull();
  expect(place([choice("drop", "place"), choice("restore", "place")])).toBe(
    "At home",
  );
});

test("a place later words state beats an earlier drop or answer", () => {
  const stated = { ...guessedHome, label: "At Nikos's", status: "stated" };
  expect(
    place(
      [choice("drop", "place"), choice("answer", "where", "work")],
      [stated as typeof guessedHome],
      [],
    ),
  ).toBe("At Nikos's");
});

test("an answer that wasn't offered is ignored", () => {
  expect(place([choice("answer", "where", "the moon")], [])).toBeNull();
});

test("company reads its own answer", () => {
  expect(
    contextLabel(
      "company",
      {
        context: [guessedHome],
        questions: [
          where,
          {
            ...where,
            key: "with-whom",
            sets: "company",
            answers: ["alone", "colleagues"],
          },
        ],
      },
      [
        choice("answer", "where", "work"),
        choice("answer", "with-whom", "colleagues"),
      ],
    ),
  ).toBe("With colleagues");
});
