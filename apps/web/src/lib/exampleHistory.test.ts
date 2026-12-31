import { describe, expect, it } from "vitest";
import { exampleHistory, PERIODS } from "./exampleHistory";

const asOf = new Date(2026, 4, 1);

describe("exampleHistory", () => {
  it("ends at today's value and never strays far from what was put in", () => {
    for (const period of PERIODS) {
      const points = exampleHistory(4_800, 5_000, period, asOf);
      expect(points.at(-1), period).toMatchObject({ value: 5_000 });
      for (const { value } of points) expect(value).toBeGreaterThanOrEqual(4_700);
      expect(new Set(points.map((point) => point.month)).size).toBe(points.length);
    }
    expect(exampleHistory(4_800, 5_000, "All", asOf)[0].value).toBe(4_800);
  });

  it("works for a loss and on New Year's Day", () => {
    const loss = exampleHistory(5_000, 4_500, "All", asOf);
    expect([loss[0].value, loss.at(-1)!.value]).toEqual([5_000, 4_500]);
    expect(exampleHistory(4_800, 5_000, "YTD", new Date(2027, 0, 1)).length).toBeGreaterThan(2);
  });
});
