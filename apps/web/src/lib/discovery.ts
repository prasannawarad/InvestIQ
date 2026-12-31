/** What a basket would do to the portfolio, shown before the user confirms it. */
import { getUniverseCandidateBySymbol } from "@investiq/engine";
import { planDiscovery, type DiscoveryBasketLine } from "./applyDiscoveryCommit";
import type { SupabaseDashboardData } from "./supabaseData";

export const ASSET_NAMES = { equity: "Stocks", debt: "Bonds", gold: "Gold", cash: "Cash" } as const;
export type AssetKey = keyof typeof ASSET_NAMES;
export const ASSET_KEYS = Object.keys(ASSET_NAMES) as AssetKey[];
export type Mix = Record<AssetKey, number>;

export type BasketPreview = {
  before: Mix;
  after: Mix;
  totalAfter: number;
  industries: Array<{ name: string; percent: number }>;
  hint: string;
};

function toMix(value: unknown): Mix {
  const record = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(ASSET_KEYS.map((key) => [key, Number(record[key] ?? 0)])) as Mix;
}

/** Room left for one holding: its own limit and the money left, whichever is smaller. */
export function maxAdd(budget: number, cap: number, basket: DiscoveryBasketLine[], symbol: string): number {
  const used = basket.reduce((sum, line) => sum + line.amount_usd, 0);
  const inThis = basket.find((line) => line.symbol === symbol)?.amount_usd ?? 0;
  return Math.max(0, Math.floor(Math.min(budget - used, cap - inThis)));
}

function industriesOf(basket: DiscoveryBasketLine[]): BasketPreview["industries"] {
  const total = basket.reduce((sum, line) => sum + line.amount_usd, 0);
  const sums = new Map<string, number>();
  for (const line of basket) {
    const industry = getUniverseCandidateBySymbol(line.symbol)?.industry ?? "other";
    sums.set(industry, (sums.get(industry) ?? 0) + line.amount_usd);
  }
  return [...sums]
    .sort((a, b) => b[1] - a[1])
    .map(([industry, amount]) => {
      const words = industry.replace(/_/g, " ");
      return { name: words.charAt(0).toUpperCase() + words.slice(1), percent: Math.round((amount / total) * 100) };
    });
}

function hintFor(after: Mix, target: Mix): string {
  const [gap] = ASSET_KEYS.map((key) => ({ key, short: target[key] - after[key] })).sort((a, b) => b.short - a.short);
  if (gap.short < 2) return "Your mix stays close to your plan.";
  const name = ASSET_NAMES[gap.key].toLowerCase();
  return `You would still be light on ${name}: ${Math.round(after[gap.key])}% against a plan of ${Math.round(target[gap.key])}%. Consider ${name} next.`;
}

/** Uses the same planning code as Confirm, so the preview and the saved result always match. */
export function previewBasket(data: SupabaseDashboardData, basket: DiscoveryBasketLine[]): BasketPreview {
  const { portfolio } = planDiscovery(data, basket, new Date().toISOString());
  const allocation = data.portfolio.allocation;
  const after = toMix(portfolio.allocation.by_asset_class);
  return {
    before: toMix(allocation.by_asset_class),
    after,
    totalAfter: Number(portfolio.summary.total_value),
    industries: industriesOf(basket),
    hint: hintFor(after, toMix(allocation.target_allocation)),
  };
}
