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
  /** What the change was worked out from. The store refuses to save if this is no longer current. */
  basis: { updatedAt?: string; fingerprint: string };
};

/** Changes whenever a holding or the portfolio itself is saved. */
export function portfolioFingerprint({ portfolio, holdings }: Pick<SupabaseDashboardData, "portfolio" | "holdings">): string {
  const rows = holdings.map((h) => `${h.id}:${h.quantity}:${h.current_value}`).sort();
  return [portfolio.as_of, ...rows].join("|");
}

function roundTo(n: number, places: number): number {
  return Math.round(n * 10 ** places) / 10 ** places;
}

export function round2(n: number): number {
  return roundTo(n, 2);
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

/** Units bought at today's price raise the average cost, so a purchase never looks like a gain. */
export function addToHolding(row: HoldingRow, amountUsd: number): void {
  const cost = row.quantity * row.avg_buy_price + amountUsd;
  row.current_value = round2(row.current_value + amountUsd);
  row.quantity = roundTo(row.quantity + amountUsd / pricePerUnit(row), 6);
  row.avg_buy_price = roundTo(cost / row.quantity, 4);
  refreshUnrealized(row);
}

/** Selling a share of the value sells the same share of the units. The caller checks there is enough. */
export function takeFromHolding(row: HoldingRow, amountUsd: number): void {
  const kept = round2(row.current_value - amountUsd);
  if (kept < 0) throw new Error(`Cannot take ${amountUsd} from ${row.symbol}`);
  row.quantity = roundTo((row.quantity * kept) / row.current_value, 6);
  row.current_value = kept;
  refreshUnrealized(row);
}

/** Made-up investments have no market price, so each unit costs one dollar. */
export function newHoldingRow(
  data: SupabaseDashboardData,
  holding: Pick<HoldingRow, "symbol" | "name" | "asset_class" | "subcategory" | "sector">,
  amountUsd: number,
  metadata: JsonRecord,
): HoldingRow {
  const id = crypto.randomUUID();
  const { symbol, name, asset_class, subcategory, sector } = holding;
  return {
    id,
    portfolio_id: data.portfolio.id,
    user_id: data.profile.id,
    external_holding_id: `iq_${symbol}_${id.slice(0, 10)}`,
    symbol,
    name,
    asset_class,
    subcategory,
    sector,
    quantity: amountUsd,
    avg_buy_price: 1,
    current_price: 1,
    current_value: amountUsd,
    unrealized_pnl: 0,
    unrealized_pnl_percent: 0,
    weight_in_portfolio: 0,
    metadata,
  };
}

/** Percentages with two decimals that add up to exactly 100. The largest one absorbs the rounding. */
export function percentShares(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return values.map(() => 0);
  const shares = values.map((value) => Math.round((value / total) * 10000));
  const largest = values.indexOf(Math.max(...values));
  shares[largest] += 10000 - shares.reduce((sum, share) => sum + share, 0);
  return shares.map((share) => share / 100);
}

function allocationOf(holdings: HoldingRow[]): Record<string, number> {
  const shares = percentShares(
    ASSET_CLASSES.map((key) =>
      holdings.filter((h) => h.asset_class === key).reduce((sum, h) => sum + h.current_value, 0),
    ),
  );
  return Object.fromEntries(ASSET_CLASSES.map((key, i) => [key, shares[i]]));
}

/**
 * Works out totals, weights and drift for the new set of holdings, and what changed against `data`.
 * The long-term target is never changed here: a what-if plan is a one-off move, not a new plan.
 */
export function buildPortfolioChange(
  data: SupabaseDashboardData,
  nextHoldings: HoldingRow[],
  nowIso: string,
): PortfolioChange {
  const total_value = round2(nextHoldings.reduce((sum, h) => sum + Math.max(0, h.current_value), 0));
  const by_asset_class = allocationOf(nextHoldings);

  const prevAllocation = asRecord(data.portfolio.allocation);
  const prevTarget = asRecord(prevAllocation.target_allocation);
  const target_allocation = Object.fromEntries(ASSET_CLASSES.map((k) => [k, Number(prevTarget[k] ?? 0)]));
  const drift_from_target = round2(
    Math.max(...ASSET_CLASSES.map((k) => Math.abs(by_asset_class[k] - Number(target_allocation[k] ?? 0)))),
  );

  const prevSummary = asRecord(data.portfolio.summary);
  const total_invested = round2(nextHoldings.reduce((sum, h) => sum + round2(h.quantity * h.avg_buy_price), 0));
  const total_returns = round2(total_value - total_invested);
  const returns_percent =
    total_invested > 0 ? round2((total_returns / total_invested) * 100) : Number(prevSummary.returns_percent ?? 0);

  const weights = percentShares(nextHoldings.map((h) => h.current_value));
  const holdings = nextHoldings.map((h, i) => ({ ...h, weight_in_portfolio: weights[i] }));
  const previousIds = new Set(data.holdings.map((h) => h.id));
  const nextIds = new Set(holdings.map((h) => h.id));

  return {
    portfolioId: data.portfolio.id,
    userId: data.portfolio.user_id,
    portfolio: {
      as_of: nowIso,
      summary: {
        ...prevSummary,
        // The day change belongs to the last price update, not to the moment of this trade.
        day_change_as_of: prevSummary.day_change_as_of ?? data.portfolio.as_of,
        total_value,
        total_invested,
        total_returns,
        returns_percent,
      },
      allocation: { ...prevAllocation, by_asset_class, target_allocation, drift_from_target },
      updated_at: nowIso,
    },
    updated: holdings.filter((h) => previousIds.has(h.id)),
    inserted: holdings.filter((h) => !previousIds.has(h.id)),
    basis: { updatedAt: data.portfolio.updated_at, fingerprint: portfolioFingerprint(data) },
    removedIds: [...previousIds].filter((id) => !nextIds.has(id)),
  };
}
