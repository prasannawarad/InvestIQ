import { expect, it } from "vitest";
import { getDemoFixtures } from "./demoFixtures";
import { maxAdd, previewBasket } from "./discovery";

const basket = [
  { symbol: "TFHLD", amount_usd: 300 },
  { symbol: "HLTHX", amount_usd: 100 },
];

it("previews the new mix, industries and the next gap", async () => {
  const preview = previewBasket(await getDemoFixtures(), basket);
  expect(preview.before.equity).toBe(65);
  expect(preview.after.equity).toBeCloseTo((3250 + 400) / 54, 1);
  expect(preview.totalAfter).toBe(5400);
  expect(preview.industries).toEqual([
    { name: "Technology", percent: 75 },
    { name: "Healthcare", percent: 25 },
  ]);
  expect(preview.hint).toContain("light on bonds: 23% against a plan of 30%");
});

it("limits one holding by its cap and by the money left", () => {
  expect(maxAdd(500, 125, [], "TFHLD")).toBe(125);
  expect(maxAdd(500, 125, [{ symbol: "TFHLD", amount_usd: 100 }], "TFHLD")).toBe(25);
  expect(maxAdd(400, 350, basket, "INDBD")).toBe(0);
  expect(maxAdd(50, 125, basket, "INDBD")).toBe(0);
});
