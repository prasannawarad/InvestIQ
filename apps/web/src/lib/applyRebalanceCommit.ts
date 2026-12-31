/** Rebalance Confirm: apply the engine's trades to the holdings, then save them. */
import type { RebalanceRecommendation, Trade } from "@investiq/data";
import { getStarterHolding } from "@investiq/engine";
import { dataStore } from "./dataStore";
import { addToHolding, buildPortfolioChange, newHoldingRow, takeFromHolding, type PortfolioChange } from "./portfolioMath";
import type { HoldingRow, SupabaseDashboardData } from "./supabaseData";
import { UserError } from "./userError";

const cents = (usd: number) => Math.round(usd * 100);
const valueInCents = (holdings: HoldingRow[]) => holdings.reduce((sum, h) => sum + cents(h.current_value), 0);

function mismatch(): UserError {
  return new UserError("This plan no longer matches your portfolio, so nothing was saved. Refresh the page for a new plan.");
}

function applyTrade(data: SupabaseDashboardData, holdings: HoldingRow[], trade: Trade, nowIso: string): void {
  const row = holdings.find((h) => h.symbol === trade.symbol);
  if (!(trade.amount_usd > 0)) throw mismatch();
  if (trade.action === "sell") {
    if (!row || cents(trade.amount_usd) > cents(row.current_value)) throw mismatch();
    takeFromHolding(row, trade.amount_usd);
    return;
  }
  if (row) {
    addToHolding(row, trade.amount_usd);
    return;
  }
  const starter = getStarterHolding(trade.symbol);
  if (!starter) throw mismatch();
  holdings.push(newHoldingRow(data, starter, trade.amount_usd, { source: "rebalance", added_at: nowIso }));
}

/** Throws when the plan cannot be carried out exactly. It never trims a trade or skips one. */
export function planRebalance(
  data: SupabaseDashboardData,
  recommendation: RebalanceRecommendation,
  nowIso: string,
): PortfolioChange {
  const holdings = data.holdings.map((h) => ({ ...h }));
  for (const trade of recommendation.trades) applyTrade(data, holdings, trade, nowIso);

  // The buys are already smaller by the tax and fees, so the total must fall by exactly that much.
  const cost = cents(recommendation.tax_cost_usd) + cents(recommendation.fees_usd);
  if (valueInCents(holdings) !== valueInCents(data.holdings) - cost) throw mismatch();

  return buildPortfolioChange(data, holdings.filter((h) => h.current_value > 0), nowIso);
}

export async function applyRebalanceCommit(
  data: SupabaseDashboardData,
  recommendation: RebalanceRecommendation,
): Promise<void> {
  await dataStore.commitPortfolio(planRebalance(data, recommendation, new Date().toISOString()));
}
