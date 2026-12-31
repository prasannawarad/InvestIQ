import { loadDemoData, type MarketContext, type Portfolio, type UserProfile } from "@investiq/data";
import { recommendRebalance, resolvePlanTarget, simulateScenario } from "@investiq/engine";
import { describe, expect, it } from "vitest";
import { describeRecommendation } from "./describe-recommendation";
import { allowedFigures, collectAllowedFigures, extractFigures, unsupportedFigures, verifiedSentences } from "./figures";
import { recommendation } from "./test-data";

const allowed = collectAllowedFigures(recommendation);
const bad = (text: string, figures = allowed) => unsupportedFigures(text, figures);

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
    ["You have 2 goals and 13 holdings.", [2, 13]],
    ["5 years", [60]],
    ["4 grand", [4000]],
    ["99 pct", [99]],
    ["\uff04\uff19\uff19\uff19", [999]],
    ["the S&P 500 and a 401(k)", []],
  ])("%s", (text, values) => {
    expect(extractFigures(text).map((f) => f.value)).toEqual(values);
  });
});

describe("unsupportedFigures", () => {
  it("accepts engine figures, sensible rounding, differences and zero fees", () => {
    expect(bad("Sell $300 and buy $298 (or $297.50). Stocks go from 65% to about 59%, a 6 point change. Tax is $3, fees are $0.")).toEqual([]);
    expect(bad("Your house goal moves two months.")).toEqual([]);
    expect(bad("About $22,000.", allowedFigures({ usd: [22300] }))).toEqual([]);
  });

  it("rejects invented, over-rounded or mislabelled figures", () => {
    expect(bad("Pay $350.")).toEqual(["$350"]);
    expect(bad("You could earn 8% a year.")).toEqual(["8%"]);
    expect(bad("Your goal is 9 months closer.")).toEqual(["9 months", "sooner"]);
    expect(bad("That is about twelve percent.")).toEqual(["twelve percent"]);
    expect(bad("Stocks fall to 58.5%.")).toEqual(["58.5%"]);
    expect(bad("300% of your money")).toEqual(["300%"]);
    expect(bad("About $20,000.", allowedFigures({ usd: [22300] }))).toEqual(["$20,000"]);
  });
});

/** Priya, "markets drop 20%", straight from the engine. */
async function realCase() {
  const demo = await loadDemoData();
  const portfolio = demo.portfolio as Portfolio;
  const userProfile = demo.userProfile as UserProfile;
  const rec = recommendRebalance(portfolio, resolvePlanTarget("scenario", "market-drop-20", {}), "scenario", {
    goals: userProfile.goals,
    monthlySavings: 500,
  });
  const scenario = simulateScenario(portfolio, "market-drop-20");
  return { rec, figures: collectAllowedFigures(rec, scenario, { portfolio, userProfile, marketContext: demo.marketContext as MarketContext }) };
}

describe("on a real plan", async () => {
  const { rec, figures } = await realCase();
  const [house, retirement] = rec.goal_impacts;

  it.each([
    "You could lose $5k today.", "It costs $5,0 00 in tax.", "That is $ 6,543.", "Stocks fall 40%.", "Stocks fall by 40 percentage points.",
    "Retirement is 3 years later.", "Retirement is two years later.", "Retirement moves by a year.", "You lose half of your money.",
    "Your money doubles.", "You would lose a third of your savings.", "Your portfolio drops to 1,234.", "Fees are \u20ac400.",
    "Sell 12 shares of JNJ.", "This happens within 6 weeks.", "It takes 10 days.", "You reach it by 2061.", "It costs $1.2.3k.", "It costs $4\n00.",
    "It costs $9\u200b99.", "It costs \uff04999.", "It costs \uff19\uff19\uff19 dollars.", "A 99 per-cent fall.", "It drops 99 pct.", "It drops 99&nbsp;%",
    "Your gain is 12 fold.", "You could make 1.5x", "It costs a few hundred dollars.", "99 out of 100 people do this.", "You drop 9 in 10.",
    "It costs 4 grand.", "You would lose five thousand.",
  ])("blocks an invented figure: %s", (text) => {
    expect(unsupportedFigures(text, figures)).not.toEqual([]);
  });

  it.each([
    "Tax is $400.", "Fees are $175.", "You should buy $175 of Johnson & Johnson.", "You would sell $210 of the bond fund.",
    "Stocks go from 57% to 65%.", "Your portfolio goes from $4,308 to $5,000.", "Bonds go from 65% to 57%.", "You will earn 25% a year.",
    "Your goals come sooner.",
    "It would move your house-down-payment goal a month closer and your retirement goal four months closer.",
    `Retirement comes ${retirement.delta_months} months closer.`, `Retirement is ${retirement.delta_months} months nearer.`, "This gets you to your goals faster.",
    `Retirement moves forward by ${retirement.delta_months} months.`, "This brings you closer to retirement.", `Retirement comes about ${retirement.delta_months} months sooner.`, `Your house goal is ${retirement.delta_months} months later.`,
  ])("blocks a real figure used wrongly: %s", (text) => {
    expect(unsupportedFigures(text, figures)).not.toEqual([]);
  });

  it.each([
    "You would sell $175 of Johnson & Johnson and $75 of JPMorgan Chase.", "Stocks go from 65% to 57%, a change of 8 percentage points.",
    "Your $5,000 would become about $4,300.", "That is a 14% drop.", "It costs about $4 in tax and $0 in fees.", "That is roughly $700 less.",
    "The S&P 500 falls 20%.", "That leaves you with $4,996.", "That leaves you with $4,995.77.", "You would sell $425 in all.",
    "Your portfolio goes from $5,000 to about $4,996.", "You save $500 a month across 2 goals.",
    `Retirement is about ${retirement.delta_months} months later.`, "This moves your mix closer to your target.", "Cash can be reached faster than stocks.", `House moves ${house.delta_months} month${house.delta_months === 1 ? "" : "s"} later.`,
  ])("allows a true sentence: %s", (text) => {
    expect(unsupportedFigures(text, figures)).toEqual([]);
  });
});

describe("goal direction", () => {
  const later = allowedFigures({ months: [1, 4], goals: [{ names: ["house"], delta: 1 }, { names: ["retirement"], delta: 4 }] });
  const sooner = allowedFigures({ months: [1, 4], goals: [{ names: ["house"], delta: -1 }, { names: ["retirement"], delta: -4 }] });

  it("blocks the reply seen on the live site, which called a delay 'closer'", () => {
    const reply = "It would move your house-down-payment goal a month closer and your retirement goal four months closer.";
    expect(bad(reply, later)).not.toEqual([]);
    expect(bad(reply, sooner)).toEqual([]);
  });

  it("allows 'closer' for the target mix in a sentence about a delay", () => {
    expect(bad("This moves you closer to your target mix, but retirement comes 4 months later.", later)).toEqual([]);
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
  it("does not double the full stop after a name that ends in one", () => {
    const [trade] = recommendation.trades;
    const text = describeRecommendation({ ...recommendation, trades: [{ ...trade, name: "JPMorgan Chase & Co." }] });
    expect(text).toContain("JPMorgan Chase & Co. ");
    expect(text).not.toContain("..");
  });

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
