import { describe, expect, it } from "vitest";
import { getDemoFixtures } from "./demoFixtures";
import { mapDashboardToPortfolio, mapDashboardToUserProfile } from "./engineAdapter";
import { boughtLabel, costBasisText, goalText, holdingStats, taxText } from "./holdingInsights";

const now = new Date("2026-12-29T12:00:00Z");
const data = await getDemoFixtures();
const get = (symbol: string) => data.holdings.find((h) => h.symbol === symbol)!;

describe("holding insights", () => {
  it("uses the holding's own numbers", () => {
    expect(costBasisText(get("AAPL"))).toBe("Bought at $165.00 on average, up 9.4%");
    expect(boughtLabel(get("AAPL"), now)).toBe("Bought 23 months ago");
    expect(taxText(get("AAPL"))).toMatch(/gain of about \$27\. We estimate the tax at 15% of the gain, about \$4\./);
  });

  it("says down, not up, when the price fell", () => {
    const fallen = { ...get("AAPL"), current_price: 150, unrealized_pnl: -29 };
    expect(costBasisText(fallen)).toContain("down 9.1%");
    expect(taxText(fallen)).toContain("loss of about $29");
  });

  it("does not invent a purchase date", () => {
    expect(boughtLabel(get("BND"), now)).toBeNull();
  });

  it("asks the engine about goals and handles having none", () => {
    const portfolio = mapDashboardToPortfolio(data);
    const profile = mapDashboardToUserProfile(data);
    expect(goalText(get("AAPL"), portfolio, profile)).toMatch(/on our estimate\. Cash usually grows more slowly\.$/);
    expect(goalText(get("AAPL"), portfolio, { ...profile, goals: [] })).toContain("Add a goal");
  });

  it("shows the real fund fee, and marks example figures as examples", () => {
    expect(holdingStats(get("BND"))).toEqual({
      note: "At today's value, this fee costs you about $0.38 a year.",
      rows: [{ term: "Expense ratio", value: "0.03% a year" }],
    });
    expect(holdingStats(get("AAPL"))?.note).toContain("example figures");
    expect(holdingStats(get("VMFXX"))).toBeNull();
  });
});
