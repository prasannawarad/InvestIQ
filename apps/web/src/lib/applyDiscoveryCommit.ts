/**
 * Discovery Confirm: add the basket to the holdings, then save them.
 * Symbols must exist in the engine's fictional universe (`getUniverseCandidateBySymbol`).
 */
import { getUniverseCandidateBySymbol, type UniverseCandidate } from "@investiq/engine";
import { dataStore } from "./dataStore";
import { addToHolding, buildPortfolioChange, newHoldingRow, round2, type PortfolioChange } from "./portfolioMath";
import type { SupabaseDashboardData } from "./supabaseData";
import { UserError } from "./userError";

function subcategoryFor(c: UniverseCandidate): string {
  if (c.asset_class === "equity") {
    if (c.size === "large") return "large_cap";
    if (c.size === "medium") return "mid_cap";
    return "small_cap";
  }
  if (c.asset_class === "debt") return "bond_etf";
  if (c.asset_class === "gold") return "gold_etf";
  return "money_market";
}

export type DiscoveryBasketLine = { symbol: string; amount_usd: number };

export function planDiscovery(
  data: SupabaseDashboardData,
  basket: DiscoveryBasketLine[],
  nowIso: string,
): PortfolioChange {
  const merged = new Map<string, number>();
  for (const line of basket) {
    const symbol = line.symbol.trim().toUpperCase();
    const amount = round2(Number(line.amount_usd));
    if (!symbol || !Number.isFinite(amount) || amount <= 0) continue;
    merged.set(symbol, round2((merged.get(symbol) ?? 0) + amount));
  }
  if (merged.size === 0) {
    throw new UserError("Your basket is empty. Add at least one position first.");
  }

  const holdings = data.holdings.map((h) => ({ ...h }));
  for (const [symbol, amountUsd] of merged) {
    const candidate = getUniverseCandidateBySymbol(symbol);
    if (!candidate) {
      throw new UserError(`We could not find "${symbol}". Reload your matches and try again.`);
    }
    const owned = holdings.find((h) => h.symbol === candidate.symbol);
    if (owned) addToHolding(owned, amountUsd);
    else {
      const holding = { ...candidate, subcategory: subcategoryFor(candidate), sector: candidate.industry };
      const metadata = { source: "kuber_discovery", added_at: nowIso, logo_stub: candidate.logo };
      holdings.push(newHoldingRow(data, holding, amountUsd, metadata));
    }
  }

  return buildPortfolioChange(data, holdings, nowIso);
}

export async function applyDiscoveryCommit(data: SupabaseDashboardData, basket: DiscoveryBasketLine[]): Promise<void> {
  await dataStore.commitPortfolio(planDiscovery(data, basket, new Date().toISOString()));
}
