/** Rebalance Confirm: apply the engine's trades to the holdings, then save them. */
import type { RebalanceRecommendation } from "@investiq/data";
import { dataStore } from "./dataStore";
import { addToHolding, buildPortfolioChange, round2, takeFromHolding, type PortfolioChange } from "./portfolioMath";
import type { HoldingRow, SupabaseDashboardData } from "./supabaseData";

/** A position worth less than a cent is treated as sold. */
const MIN_POSITION_USD = 0.01;

function resolveHoldingsRow(
  holdings: HoldingRow[],
  symbol: string
): HoldingRow | undefined {
  const direct = holdings.find((h) => h.symbol === symbol);
  if (direct) return direct;
  const ac = symbol.includes("DEBT")
    ? "debt"
    : symbol.includes("GOLD")
      ? "gold"
      : symbol.includes("CASH")
        ? "cash"
        : "equity";
  const pool = holdings
    .filter((h) => h.asset_class === ac)
    .sort((a, b) => b.current_value - a.current_value);
  return pool[0];
}

/** Taxes and fees come out of every position in proportion to its size. */
function spreadCostAcrossHoldings(holdings: HoldingRow[], costUsd: number): void {
  const total = holdings.reduce((sum, h) => sum + Math.max(0, h.current_value), 0);
  if (costUsd <= 0 || total <= 0) return;
  const ratio = Math.min(costUsd, total) / total;
  for (const row of holdings) {
    const cut = round2(row.current_value * ratio);
    if (cut > 0) takeFromHolding(row, cut);
  }
}

export function planRebalance(
  data: SupabaseDashboardData,
  recommendation: RebalanceRecommendation,
  newTargetAllocation: Record<string, number> | null,
  nowIso: string,
): PortfolioChange {
  const holdings = data.holdings.map((h) => ({ ...h }));
  for (const trade of recommendation.trades) {
    const row = resolveHoldingsRow(holdings, trade.symbol);
    if (!row) continue;
    if (trade.action === "sell") takeFromHolding(row, trade.amount_usd);
    else addToHolding(row, trade.amount_usd);
  }
  spreadCostAcrossHoldings(holdings, round2(recommendation.tax_cost_usd + recommendation.fees_usd));

  const kept = holdings.filter((h) => h.current_value >= MIN_POSITION_USD);
  return buildPortfolioChange(data, kept, newTargetAllocation, nowIso);
}

export async function applyRebalanceCommit(
  data: SupabaseDashboardData,
  recommendation: RebalanceRecommendation,
  newTargetAllocation: Record<string, number> | null,
): Promise<void> {
  await dataStore.commitPortfolio(
    planRebalance(data, recommendation, newTargetAllocation, new Date().toISOString()),
  );
}
