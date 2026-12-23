// The AI estimates one unit at a normal portion; code scales it (spec #10,
// "The AI extracts, code scores"). Imports carry their .ts extension, which Deno requires.
import type { PORTIONS } from "./parse-output.ts";

export type Portion = (typeof PORTIONS)[number];
export type Nutrition = {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
};
export type ScalableItem = {
  quantity: number;
  portion: Portion | null;
  nutrition: Nutrition;
};

// Tuned with the evals.
const PORTION_FACTORS: Record<Portion, number> = {
  small: 0.75,
  normal: 1,
  large: 1.35,
  xl: 1.7,
};

// Unrounded: callers round for display.
export function mealTotals(items: readonly ScalableItem[]): Nutrition {
  const totals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
  for (const { quantity, portion, nutrition } of items) {
    const factor = quantity * (portion ? PORTION_FACTORS[portion] : 1);
    totals.kcal += nutrition.kcal * factor;
    totals.proteinG += nutrition.proteinG * factor;
    totals.carbsG += nutrition.carbsG * factor;
    totals.fatG += nutrition.fatG * factor;
  }
  return totals;
}

export function dayTotals(
  meals: readonly { items: readonly ScalableItem[] }[],
): Nutrition {
  return mealTotals(meals.flatMap((meal) => meal.items));
}
