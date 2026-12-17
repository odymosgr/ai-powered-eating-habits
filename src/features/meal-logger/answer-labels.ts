import type { Question } from "./thread-entries";

// Answers that set a field are its values ("onTheGo"), shown as words. Other
// answers are the AI's own words, and numbers stay numbers.
const LABELS: Record<string, string> = {
  // Places
  home: "Home",
  work: "Work",
  restaurant: "Restaurant",
  onTheGo: "On the go",
  elsewhere: "Elsewhere",
  // Company
  alone: "Alone",
  family: "Family",
  friends: "Friends",
  colleagues: "Colleagues",
  others: "Others",
  // Parts of the day
  now: "Just now",
  morning: "Morning",
  lunchtime: "Lunchtime",
  afternoon: "Afternoon",
  evening: "Evening",
  lateNight: "Late night",
  // Portions
  small: "Small",
  normal: "Normal",
  large: "Large",
  xl: "XL",
};

export function answerLabel(sets: Question["sets"], value: string): string {
  if (sets === null || sets === "quantity") return value;
  return LABELS[value] ?? value;
}
