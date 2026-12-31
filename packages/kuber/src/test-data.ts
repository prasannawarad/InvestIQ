import type { RebalanceRecommendation } from "@investiq/data";

/** Shared by the tests in this folder. */
export const recommendation: RebalanceRecommendation = {
  source: "drift",
  trades: [
    { action: "sell", symbol: "AAPL", name: "Apple Inc.", amount_usd: 300, reason: "Trim" },
    { action: "buy", symbol: "BND", name: "Vanguard Total Bond Market ETF", amount_usd: 297.5, reason: "Refill" },
  ],
  before_allocation: { equity: 65, debt: 25, gold: 5, cash: 5 },
  after_allocation: { equity: 58.97, debt: 31.03, gold: 5, cash: 5 },
  tax_cost_usd: 2.51,
  fees_usd: 0,
  goal_impacts: [{ goal_id: "g", goal_name: "House down payment", delta_months: 2, monthly_saving: 250, months_needed: 90, months_left: 30 }],
  rationale_summary: "Routine drift rebalance.",
};
