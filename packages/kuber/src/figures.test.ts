import { loadDemoData, type MarketContext, type Portfolio, type UserProfile } from "@investiq/data";
import { recommendRebalance, simulateScenario } from "@investiq/engine";
import { describe, expect, it } from "vitest";
import { describeRecommendation } from "./describe-recommendation";
import { collectAllowedFigures, extractFigures, unsupportedFigures, verifiedSentences } from "./figures";
import { recommendation } from "./test-data";

const allowed = collectAllowedFigures(recommendation);
const bad = (text: string, figures = allowed) => unsupportedFigures(text, figures).map((f) => f.value);

describe("extractFigures", () => {
  it.each([
    ["$1,250.50.", [1250.5]],
    ["about $22k", [22000]],
    ["$1.2 million", [1200000]],
    ["300 dollars", [300]],
    ["**$300**", [300]],
    ["5–10%", [5, 10]],
    ["3.5 percent", [3.5]],
    ["six percentage points", [6]],
    ["twenty-five percent", [25]],
    ["one hundred and fifty dollars", [150]],
    ["2 months", [2]],
    ["from $300 to 15%", [300, 15]],
    ["You have 2 goals and 13 holdings.", []],
  ])("%s", (text, values) => {
    expect(extractFigures(text).map((f) => f.value)).toEqual(values);
  });
});

describe("unsupportedFigures", () => {
  it("accepts engine figures, sensible rounding, differences and zero fees", () => {
    expect(bad("Sell $300 and buy $298 (or $297.50). Stocks go from 65% to about 59%, a 6 point change. Tax is $3, fees are $0.")).toEqual([]);
    expect(bad("Your house goal moves two months.")).toEqual([]);
    expect(bad("About $22,000.", { usd: [22300], percent: [], months: [] })).toEqual([]);
  });

  it("rejects invented, over-rounded or mislabelled figures", () => {
    expect(bad("Sell $350.")).toEqual([350]);
    expect(bad("You could earn 8% a year.")).toEqual([8]);
    expect(bad("Your goal is 9 months closer.")).toEqual([9]);
    expect(bad("That is about twelve percent.")).toEqual([12]);
    expect(bad("Stocks fall to 58.5%.")).toEqual([58.5]);
    expect(bad("300% of your money")).toEqual([300]);
    expect(bad("About $20,000.", { usd: [22300], percent: [], months: [] })).toEqual([20000]);
  });
});

describe("verifiedSentences", () => {
  async function run(...tokens: string[]) {
    const out: string[] = [];
    async function* source() {
      yield* tokens;
    }
    for await (const s of verifiedSentences(source(), allowed)) out.push(s);
    return out;
  }

  it("releases whole sentences and does not split decimals", async () => {
    expect(await run("Buy $29", "7.", "50 of bonds", ". Do", "ne.")).toEqual(["Buy $297.50 of bonds. ", "Done."]);
  });

  it("drops a last sentence that was cut off", async () => {
    expect(await run("All good. The tax is $2,5")).toEqual(["All good. "]);
  });
});

describe("describeRecommendation", () => {
  it("only uses figures that pass its own check, for every engine mode", async () => {
    const demo = await loadDemoData();
    const portfolio = demo.portfolio as Portfolio;
    const context = {
      portfolio,
      userProfile: demo.userProfile as UserProfile,
      marketContext: demo.marketContext as MarketContext,
    };
    for (const source of ["drift", "scenario", "panic"] as const) {
      const rec = recommendRebalance(portfolio, { equity: 45, debt: 32, gold: 13, cash: 10 }, source);
      const scenario = simulateScenario(portfolio, "market-drop-20");
      const text = describeRecommendation(rec, scenario);
      expect(text).toContain("Nothing changes until you confirm.");
      expect(bad(text, collectAllowedFigures(rec, scenario, context))).toEqual([]);
    }
  });

  it("says a withdrawal plan prepares cash and takes nothing out", () => {
    const text = describeRecommendation(recommendation, { scenario: "withdraw-20-percent", projected_total_value: 4000 });
    expect(text).toContain("about $4,000 would be left");
    expect(text).toContain("does not take any money out");
  });

  it("is calm when there is nothing to do", () => {
    expect(describeRecommendation({ ...recommendation, trades: [] })).toBe(
      "Your mix is close to your plan, so there is nothing to change right now.",
    );
  });

  it("says whether a goal moves later or sooner", () => {
    expect(describeRecommendation(recommendation)).toContain("House down payment about 2 months later");
  });
});
