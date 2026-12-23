import type { LoggedMeal, LoggedMealItem } from "@/lib/data/meal-log";
import { addDays, weekdayName } from "@/lib/days";
import { PART_OF_DAY_LABELS, type PartOfDay } from "@/shared/part-of-day";
import type {
  COMPANY,
  ParseOutput,
  PLACES,
  PORTIONS,
} from "@/shared/parse-output";

type Question = ParseOutput["questions"][number];

export { PART_OF_DAY_LABELS };

// Answers that set a field are its values ("onTheGo"), shown as words. Other
// answers are the AI's own words, and numbers stay numbers.
const WORDS = {
  place: {
    home: "Home",
    work: "Work",
    restaurant: "Restaurant",
    onTheGo: "On the go",
    elsewhere: "Elsewhere",
  } satisfies Record<(typeof PLACES)[number], string>,
  company: {
    alone: "Alone",
    family: "Family",
    friends: "Friends",
    colleagues: "Colleagues",
    others: "Others",
  } satisfies Record<(typeof COMPANY)[number], string>,
  partOfDay: {
    now: "Just now",
    ...PART_OF_DAY_LABELS,
  } satisfies Record<PartOfDay | "now", string>,
  portion: {
    small: "Small",
    normal: "Normal",
    large: "Large",
    xl: "XL",
  } satisfies Record<(typeof PORTIONS)[number], string>,
};

// The day an answer to the day question means: a days-ago, counted from the
// day the log was started.
export function answeredDay(value: string, startDay: string): string {
  return addDays(startDay, -Number(value));
}

// An answer's button, and my bubble once it's picked. nameDay says how to name
// the day an answer to the day question means.
export function answerLabel(
  question: Question,
  value: string,
  startDay: string,
  nameDay: (day: string) => string,
): string {
  if (question.sets === "day") return nameDay(answeredDay(value, startDay));
  if (question.sets === null || question.sets === "quantity") return value;
  const words: Record<string, string> = WORDS[question.sets];
  return words[value] ?? value;
}

// A how-many answer's chip on the meal card, beside its item: "× 3" when the
// unit is the food itself (eggs), else the units ("5 handfuls").
function quantityChip(value: string, item: LoggedMealItem | undefined) {
  if (!item || item.name.toLowerCase().includes(item.unit.toLowerCase())) {
    return `× ${value}`;
  }
  return `${value} ${Number(value) === 1 ? item.unit : plural(item.unit)}`;
}

function plural(unit: string): string {
  return /(s|x|ch|sh)$/.test(unit) ? `${unit}es` : `${unit}s`;
}

// The latest choice about a question wins.
export function latestReply<Reply extends { targetKey: string }>(
  replies: Reply[],
  questionKey: string,
): Reply | undefined {
  return replies.findLast((reply) => reply.targetKey === questionKey);
}

// The meal card's context chips: a dropped guess is left off, as is a guess an
// answer replaces (a place or company, or when it was eaten). Code keeps the
// place and company chips' keys across re-parses, so a drop still finds its
// guess after Add more; what later words state stands.
export function mealContext(
  meal: LoggedMeal,
  answers: ReturnType<typeof mealAnswers>,
): string[] {
  const latest = new Map(
    meal.guessChoices.map((choice) => [choice.targetKey, choice.kind]),
  );
  const answered = (kind: LoggedMeal["context"][number]["kind"]) =>
    answers.some(
      (answer) => answer.sets === (kind === "eatenAt" ? "partOfDay" : kind),
    );
  return meal.context
    .filter(
      (chip) =>
        (chip.status === "stated" || latest.get(chip.key) !== "drop") &&
        !answered(chip.kind),
    )
    .map((chip) => chip.label);
}

// The meal card's answers, in the order asked: a skip leaves its question off,
// and an answer the parse didn't offer is ignored, as Done does
// (supabase/migrations/20261217160000_finish_log_thread_applies_answers.sql).
export function mealAnswers(
  meal: LoggedMeal,
): { itemKey: string | null; sets: Question["sets"]; chip: string }[] {
  return meal.questions.flatMap((question) => {
    const value = latestReply(meal.replies, question.key)?.value;
    if (!value || !question.answers.includes(value)) return [];
    return [
      {
        itemKey: question.itemKey,
        sets: question.sets,
        chip:
          question.sets === "quantity"
            ? quantityChip(
                value,
                meal.items.find((item) => item.key === question.itemKey),
              )
            : // Looked at on any later day, so never "Today".
              answerLabel(question, value, meal.startDay, weekdayName),
      },
    ];
  });
}
