/** Money must never appear or vanish. Random portfolios, every mode, confirmed again and again. */
import { describe, expect, it } from "vitest";
import { recommendRebalance, resolvePlanTarget, type RebalanceSource, type ScenarioName } from "@investiq/engine";
import type { RebalanceRecommendation } from "@investiq/data";
import { planRebalance } from "./applyRebalanceCommit";
import { getDemoFixtures } from "./demoFixtures";
import { mapDashboardToPortfolio } from "./engineAdapter";
import { buildPortfolioChange, type PortfolioChange } from "./portfolioMath";
import { PortfolioChangedError } from "./userError";
import type { HoldingRow, SupabaseDashboardData } from "./supabaseData";

const MODES: Array<{ source: RebalanceSource; scenario: ScenarioName }> = [
  { source: "drift", scenario: "market-drop-20" },
  { source: "panic", scenario: "market-drop-20" },
  { source: "scenario", scenario: "market-drop-20" },
  { source: "scenario", scenario: "market-drop-30" },
  { source: "scenario", scenario: "inflation-stays-high" },
  { source: "scenario", scenario: "withdraw-20-percent" },
  { source: "scenario", scenario: "lose-job-need-emergency" },
];
const CLASSES = ["equity", "debt", "gold", "cash"] as const;
const cents = (usd: number) => Math.round(usd * 100);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** mulberry32: small seeded generator, so a failure can be repeated. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomPortfolio(base: SupabaseDashboardData, random: () => number): SupabaseDashboardData {
  const scale = 10 ** (random() * 5);
  const holdings: HoldingRow[] = Array.from({ length: 1 + Math.floor(random() * 14) }, (_, i) => {
    const value = Math.max(0.01, Math.round(random() ** 2 * scale * 100) / 100);
    const price = 1 + Math.round(random() * 40000) / 100;
    const cost = Math.max(0.01, Math.round(price * (0.5 + random()) * 100) / 100);
    const quantity = value / price;
    return {
      ...base.holdings[0],
      id: `h${i}`, external_holding_id: `h${i}`, symbol: `S${i}`, name: `Holding ${i}`,
      asset_class: CLASSES[Math.floor(random() * 4)],
      quantity, avg_buy_price: cost, current_price: price, current_value: value,
      unrealized_pnl: value - quantity * cost, unrealized_pnl_percent: (price / cost - 1) * 100,
      metadata: random() < 0.5 ? { purchase_date: "2026-12-01" } : { purchase_date: "2020-01-01" },
    };
  });
  const cuts = [random(), random(), random()].map((n) => Math.round(n * 100)).sort((a, b) => a - b);
  const plan = [cuts[0], cuts[1] - cuts[0], cuts[2] - cuts[1], 100 - cuts[2]];
  const target_allocation = Object.fromEntries(CLASSES.map((key, i) => [key, plan[i]]));
  return { ...base, holdings, portfolio: { ...base.portfolio, allocation: { ...base.portfolio.allocation, target_allocation } } };
}

function save(data: SupabaseDashboardData, change: PortfolioChange): SupabaseDashboardData {
  return { ...data, portfolio: { ...data.portfolio, ...change.portfolio }, holdings: [...change.updated, ...change.inserted] };
}

function distance(holdings: HoldingRow[], target: Record<string, number>): number {
  const total = sum(holdings.map((h) => h.current_value));
  return sum(CLASSES.map((key) =>
    Math.abs((sum(holdings.filter((h) => h.asset_class === key).map((h) => h.current_value)) / total) * 100 - (target[key] ?? 0))));
}

/** Runs one confirm, checks every rule and returns the saved portfolio, or null when nothing was proposed. */
function confirm(data: SupabaseDashboardData, mode: (typeof MODES)[number]): SupabaseDashboardData | null {
  const portfolio = mapDashboardToPortfolio(data);
  const target = resolvePlanTarget(mode.source, mode.scenario, portfolio.allocation.target_allocation);
  const rec = recommendRebalance(portfolio, target, mode.source);
  if (rec.trades.length === 0) return null;

  const sells = rec.trades.filter((t) => t.action === "sell");
  const buys = rec.trades.filter((t) => t.action === "buy");
  const sold = sum(sells.map((t) => cents(t.amount_usd)));
  const cost = cents(rec.tax_cost_usd) + cents(rec.fees_usd);
  expect(rec.trades.every((t) => t.amount_usd > 0)).toBe(true);
  expect(sold).toBe(sum(buys.map((t) => cents(t.amount_usd))) + cost);
  if (mode.source !== "drift") expect(buys.some((t) => data.holdings.find((h) => h.symbol === t.symbol)?.asset_class === "equity")).toBe(false);
  for (const trade of sells) {
    expect(cents(trade.amount_usd)).toBeLessThanOrEqual(cents(data.holdings.find((h) => h.symbol === trade.symbol)!.current_value));
  }

  const change = planRebalance(data, rec, "2026-12-30T00:00:00Z");
  const saved = save(data, change);
  const before = sum(data.holdings.map((h) => cents(h.current_value)));
  expect(cents(portfolio.summary.total_value)).toBe(before);
  expect(sum(saved.holdings.map((h) => cents(h.current_value)))).toBe(before - cost);
  expect(cents(saved.portfolio.summary.total_value as number)).toBe(before - cost);
  expect(cents(sum(saved.holdings.map((h) => h.weight_in_portfolio)))).toBe(10000);
  expect(cents(sum(Object.values(saved.portfolio.allocation.by_asset_class as Record<string, number>)))).toBe(10000);
  for (const h of saved.holdings) {
    expect(Math.min(h.current_value, h.quantity, h.avg_buy_price, h.weight_in_portfolio)).toBeGreaterThanOrEqual(0);
  }
  expect(distance(saved.holdings, target)).toBeLessThan(distance(data.holdings, target));
  return saved;
}

describe("money is conserved", () => {
  it("over 600 random portfolios, 7 modes and up to 6 confirms each", async () => {
    const base = await getDemoFixtures();
    let confirmed = 0;
    for (let seed = 1; seed <= 600; seed += 1) {
      const start = randomPortfolio(base, seeded(seed));
      for (const mode of MODES) {
        let data: SupabaseDashboardData | null = start;
        for (let round = 0; round < 6 && data; round += 1) {
          try {
            data = confirm(data, mode);
          } catch (error) {
            throw new Error(`seed ${seed}, ${mode.source}/${mode.scenario}, confirm ${round + 1}: ${(error as Error).message}`);
          }
          if (data) confirmed += 1;
        }
      }
    }
    console.log(`checked ${confirmed} confirms`);
    expect(confirmed).toBeGreaterThan(5000);
  });

  it("over mixed sequences of modes on Priya's portfolio, and the plan runs out", async () => {
    const random = seeded(7);
    for (let run = 0; run < 100; run += 1) {
      let data = await getDemoFixtures();
      for (let round = 0; round < 12; round += 1) data = confirm(data, MODES[Math.floor(random() * MODES.length)]) ?? data;
    }
    for (const mode of MODES) {
      let data: SupabaseDashboardData | null = await getDemoFixtures();
      let rounds = 0;
      while (data && rounds < 20) {
        data = confirm(data, mode);
        rounds += 1;
      }
      expect(rounds).toBeLessThan(10);
    }
  });
});

describe("one plan at a time", () => {
  const plan = async (source: RebalanceSource, scenario: ScenarioName = "market-drop-20") => {
    const data = await getDemoFixtures();
    const portfolio = mapDashboardToPortfolio(data);
    return { data, rec: recommendRebalance(portfolio, resolvePlanTarget(source, scenario, portfolio.allocation.target_allocation), source) };
  };

  it("shares a sale instead of emptying one stock, and says how much is sold", async () => {
    const { data, rec } = await plan("drift");
    for (const trade of rec.trades.filter((t) => t.action === "sell")) {
      const held = data.holdings.find((h) => h.symbol === trade.symbol)!.current_value;
      expect(trade.amount_usd).toBeLessThanOrEqual(held / 2 + 1);
      expect(trade.reason).toContain(`about ${Math.round((trade.amount_usd / held) * 100)}% of it`);
    }
  });

  it("refuses an impossible plan and saves nothing different", async () => {
    const { data, rec } = await plan("scenario");
    const broken = (patch: (r: RebalanceRecommendation) => void) => {
      const copy = structuredClone(rec);
      patch(copy);
      return () => planRebalance(data, copy, "x");
    };
    expect(broken((r) => { r.trades[0].amount_usd = 9999; })).toThrow(PortfolioChangedError);
    expect(broken((r) => { r.trades[0].symbol = "GONE"; })).toThrow(PortfolioChangedError);
    expect(broken((r) => { r.trades.pop(); })).toThrow(PortfolioChangedError);
    expect(broken((r) => { r.tax_cost_usd += 1; })).toThrow(PortfolioChangedError);
  });

  it("creates a holding for a class the user does not own", async () => {
    const { data } = await plan("panic");
    const noCash = { ...data, holdings: data.holdings.filter((h) => h.asset_class !== "cash") };
    const saved = confirm(noCash, { source: "scenario", scenario: "withdraw-20-percent" })!;
    expect(saved.holdings.find((h) => h.asset_class === "cash")).toMatchObject({ symbol: "CASH_RESERVE", unrealized_pnl: 0 });
  });
});

it("keeps the date of the last market move when a rebalance moves the as-of date", async () => {
  const data = await getDemoFixtures();
  const once = buildPortfolioChange(data, data.holdings, "2026-12-30T10:00:00.000Z");
  expect(once.portfolio.summary.day_change_as_of).toBe(data.portfolio.as_of);
  const later = { ...data, portfolio: { ...data.portfolio, ...once.portfolio } };
  expect(buildPortfolioChange(later, data.holdings, "2026-12-31T10:00:00.000Z").portfolio.summary.day_change_as_of).toBe(data.portfolio.as_of);
});
