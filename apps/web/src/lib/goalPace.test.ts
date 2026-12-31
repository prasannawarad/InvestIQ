import { describe, expect, it } from "vitest";
import { assumptionText, paceText, shiftText } from "./goalPace";

const goal = { goal_id: "g", goal_name: "House", delta_months: 1, monthly_saving: 250, months_needed: 90, months_left: 29 };

describe("goal pace", () => {
  it("says calmly when the savings rate is not enough", () => {
    expect(paceText(goal)).toBe(
      "At $250 a month, it takes about 8 years. Your date is in about 2 years, so you would need to save more, move the date or lower the target.",
    );
    expect(paceText({ ...goal, months_needed: null })).toContain("out of reach for now");
  });
  it("handles goals that are on time, past or done", () => {
    expect(paceText({ ...goal, months_needed: 20 })).toBe("At $250 a month, it takes about 20 months, which is in time for your date.");
    expect(paceText({ ...goal, months_left: 0 })).toContain("already past");
    expect(paceText({ ...goal, months_needed: 0 })).toContain("already saved enough");
  });
  it("explains the direction and the reason", () => {
    expect([shiftText(0), shiftText(1), shiftText(-3)]).toEqual(["no real change", "about 1 month later", "about 3 months sooner"]);
    expect(assumptionText(500, true)).toContain("not because of the tax");
    expect(assumptionText(500, false)).not.toContain("tax");
  });
});
