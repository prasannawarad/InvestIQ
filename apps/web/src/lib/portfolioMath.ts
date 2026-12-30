/** Bookkeeping shared by the rebalance and discovery confirms. Pure: no storage here. */
import type { HoldingRow, JsonRecord, SupabaseDashboardData } from "./supabaseData";

const ASSET_CLASSES = ["equity", "debt", "gold", "cash"] as const;

export type PortfolioChange = {
  portfolioId: string;
  userId: string;
  portfolio: { as_of: string; summary: JsonRecord; allocation: JsonRecord; updated_at: string };
  updated: HoldingRow[];
  inserted: HoldingRow[];
  removedIds: string[];
};

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object") return value as Record<string, unknown>;
  return {};
}

export function pricePerUnit(row: HoldingRow): number {
  if (row.current_price > 0) return row.current_price;
  return row.avg_buy_price > 0 ? row.avg_buy_price : 1;
}

export function refreshUnrealized(row: HoldingRow): void {
  const costBasis = round2(row.quantity * row.avg_buy_price);
  row.unrealized_pnl = round2(row.current_value - costBasis);
  row.unrealized_pnl_percent = costBasis > 0 ? round2((row.unrealized_pnl / costBasis) * 100) : 0;
}

export function addToHolding(row: HoldingRow, amountUsd: number): void {
  row.current_value = round2(row.current_value + amountUsd);
  row.quantity = round2(row.quantity + amountUsd / pricePerUnit(row));
  refreshUnrealized(row);
}

export function takeFromHolding(row: HoldingRow, amountUsd: number): void {
  const cut = Math.min(amountUsd, row.current_value);
  row.current_value = round2(Math.max(0, row.current_value - cut));
  row.quantity = round2(Math.max(0, row.quantity - cut / pricePerUnit(row)));
  refreshUnrealized(row);
}

function allocationOf(holdings: HoldingRow[], total: number): Record<string, number> {
  const sums: Record<string, number> = { equity: 0, debt: 0, gold: 0, cash: 0 };
  for (const h of holdings) {
    const key = sums[h.asset_class] != null ? h.asset_class : "equity";
    sums[key] = round2(sums[key] + Math.max(0, h.current_value));
  }
  return Object.fromEntries(ASSET_CLASSES.map((k) => [k, total > 0 ? round2((sums[k] / total) * 100) : 0]));
}

/** Works out totals, weights and drift for the new set of holdings, and what changed against `data`. */
export function buildPortfolioChange(
  data: SupabaseDashboardData,
  nextHoldings: HoldingRow[],
  newTarget: Record<string, number> | null,
  nowIso: string,
): PortfolioChange {
  const total_value = round2(nextHoldings.reduce((sum, h) => sum + Math.max(0, h.current_value), 0));
  const by_asset_class = allocationOf(nextHoldings, total_value);

  const prevAllocation = asRecord(data.portfolio.allocation);
  const prevTarget = asRecord(prevAllocation.target_allocation);
  const target_allocation =
    newTarget ?? Object.fromEntries(ASSET_CLASSES.map((k) => [k, Number(prevTarget[k] ?? 0)]));
  const drift_from_target = round2(
    Math.max(...ASSET_CLASSES.map((k) => Math.abs(by_asset_class[k] - Number(target_allocation[k] ?? 0)))),
  );

  const prevSummary = asRecord(data.portfolio.summary);
  const total_invested = round2(nextHoldings.reduce((sum, h) => sum + round2(h.quantity * round2(h.avg_buy_price)), 0));
  const total_returns = round2(total_value - total_invested);
  const returns_percent =
    total_invested > 0 ? round2((total_returns / total_invested) * 100) : Number(prevSummary.returns_percent ?? 0);

  const holdings = nextHoldings.map((h) => ({
    ...h,
    weight_in_portfolio: total_value > 0 ? round2((h.current_value / total_value) * 100) : 0,
  }));
  const previousIds = new Set(data.holdings.map((h) => h.id));
  const nextIds = new Set(holdings.map((h) => h.id));

  return {
    portfolioId: data.portfolio.id,
    userId: data.portfolio.user_id,
    portfolio: {
      as_of: nowIso,
      summary: { ...prevSummary, total_value, total_invested, total_returns, returns_percent },
      allocation: { ...prevAllocation, by_asset_class, target_allocation, drift_from_target },
      updated_at: nowIso,
    },
    updated: holdings.filter((h) => previousIds.has(h.id)),
    inserted: holdings.filter((h) => !previousIds.has(h.id)),
    removedIds: [...previousIds].filter((id) => !nextIds.has(id)),
  };
}
