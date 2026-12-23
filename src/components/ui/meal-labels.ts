import type { Nutrition } from "@/shared/meal-nutrition";

export function mealCountLabel(count: number): string {
  return `${count} ${count === 1 ? "meal" : "meals"}`;
}

export function kcalLabel({ kcal }: Nutrition): string {
  return `≈ ${Math.round(kcal).toLocaleString("en-US")} kcal`;
}

export function macrosLabel({ proteinG, carbsG, fatG }: Nutrition): string {
  return `P:${Math.round(proteinG)} C:${Math.round(carbsG)} F:${Math.round(fatG)}`;
}
