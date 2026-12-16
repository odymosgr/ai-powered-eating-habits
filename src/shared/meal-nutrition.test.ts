import { mealTotals } from "./meal-nutrition";

const egg = {
  quantity: 2,
  portion: null,
  nutrition: { kcal: 70, proteinG: 6, carbsG: 0.5, fatG: 5 },
};

test("an item counts its nutrition once per unit", () => {
  expect(mealTotals([egg])).toEqual({
    kcal: 140,
    proteinG: 12,
    carbsG: 1,
    fatG: 10,
  });
});

test.each([
  ["small", 300],
  ["normal", 400],
  ["large", 540],
  ["xl", 680],
] as const)("a %s portion scales the item", (portion, kcal) => {
  const pasta = {
    quantity: 1,
    portion,
    nutrition: { kcal: 400, proteinG: 0, carbsG: 0, fatG: 0 },
  };

  expect(mealTotals([pasta]).kcal).toBeCloseTo(kcal);
});

test("the totals sum every item, scaled", () => {
  const rice = {
    quantity: 2,
    portion: "large" as const,
    nutrition: { kcal: 200, proteinG: 4, carbsG: 44, fatG: 0.4 },
  };

  const totals = mealTotals([egg, rice]);

  // 140 + 2 × 200 × 1.35
  expect(totals.kcal).toBeCloseTo(680);
  expect(totals.proteinG).toBeCloseTo(22.8);
  expect(totals.carbsG).toBeCloseTo(119.8);
  expect(totals.fatG).toBeCloseTo(11.08);
});

test("a meal with no items totals zero", () => {
  expect(mealTotals([])).toEqual({ kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 });
});
