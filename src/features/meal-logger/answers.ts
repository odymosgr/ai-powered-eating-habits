import type { LoggedMeal } from "@/lib/data/meal-log";
import type { PartOfDay } from "@/shared/part-of-day";
import type { COMPANY, PLACES, PORTIONS } from "@/shared/parse-output";

import type { Question } from "./thread-entries";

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
    morning: "Morning",
    lunchtime: "Lunchtime",
    afternoon: "Afternoon",
    evening: "Evening",
    lateNight: "Late night",
  } satisfies Record<PartOfDay | "now", string>,
  portion: {
    small: "Small",
    normal: "Normal",
    large: "Large",
    xl: "XL",
  } satisfies Record<(typeof PORTIONS)[number], string>,
};

// An answer's button, and my bubble once it's picked.
export function answerLabel(question: Question, value: string): string {
  if (question.sets === null || question.sets === "quantity") return value;
  const words: Record<string, string> = WORDS[question.sets];
  return words[value] ?? value;
}

// An answer's chip on the meal card, beside its item: "× 3" for how many.
function answerChip(question: Question, value: string): string {
  return question.sets === "quantity"
    ? `× ${value}`
    : answerLabel(question, value);
}

// The latest choice about a question wins.
export function latestReply<Reply extends { targetKey: string }>(
  replies: Reply[],
  questionKey: string,
): Reply | undefined {
  return replies.findLast((reply) => reply.targetKey === questionKey);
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
        chip: answerChip(question, value),
      },
    ];
  });
}
