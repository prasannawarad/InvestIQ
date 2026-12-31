/** Plain sentences about one holding, worked out from saved data. Nothing here is estimated by an AI. */
import type { Portfolio, UserProfile } from "@investiq/data";
import { computeGoalImpact } from "@investiq/engine";
import { formatUsd } from "./format";
import type { GlossaryTerm } from "./glossary";
import type { HoldingRow } from "./supabaseData";

const DAY_MS = 24 * 60 * 60 * 1000;

const SIZE_LABELS: Record<string, string> = {
  large_cap: "Big established company",
  mid_cap: "Medium growing company",
  small_cap: "Small growing company",
  index_fund: "Broad market fund",
  large_cap_active: "Fund of big companies",
  corporate_bond: "Corporate bond fund",
  bond_etf: "Bond fund",
  gold_etf: "Gold fund",
  money_market: "Cash-like fund",
};

export function sizeLabel(subcategory: string): string {
  return SIZE_LABELS[subcategory] ?? "Diversified holding";
}

export function purchaseDate(holding: HoldingRow): Date | null {
  const raw = holding.metadata?.purchase_date;
  const date = typeof raw === "string" ? new Date(raw) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

export function boughtLabel(holding: HoldingRow, now = new Date()): string | null {
  const bought = purchaseDate(holding);
  if (!bought) return null;
  const months = Math.round((now.getTime() - bought.getTime()) / (30.44 * DAY_MS));
  if (months < 1) return "Bought this month";
  return `Bought ${months} month${months === 1 ? "" : "s"} ago`;
}

export function costBasisText(holding: HoldingRow): string {
  if (holding.avg_buy_price <= 0) return "We do not have a purchase price for this.";
  const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(holding.avg_buy_price);
  const percent = ((holding.current_price - holding.avg_buy_price) / holding.avg_buy_price) * 100;
  if (Math.abs(percent) < 0.05) return `Bought at ${price} on average, about the same as now`;
  return `Bought at ${price} on average, ${percent > 0 ? "up" : "down"} ${Math.abs(percent).toFixed(1)}%`;
}

export function taxText(holding: HoldingRow, now = new Date()): string {
  const gain = holding.unrealized_pnl;
  if (gain < 0) return `Selling all of it now would be a loss of about ${formatUsd(-gain)}, so there is no gain to tax.`;
  if (Math.round(gain) === 0) return "Selling now would create almost no gain, so little or no tax.";
  const bought = purchaseDate(holding);
  const base = `Selling all of it now would create a gain of about ${formatUsd(gain)}`;
  if (!bought) return `${base}.`;
  const longTerm = now.getTime() - bought.getTime() >= 365 * DAY_MS;
  return longTerm
    ? `${base}. You have held it for over a year, so the lower long-term tax rate usually applies.`
    : `${base}. You have held it for under a year, so it is usually taxed like income.`;
}

/** What the engine expects for each goal if this holding were moved to cash. */
export function goalText(holding: HoldingRow, portfolio: Portfolio, profile: UserProfile): string {
  if (profile.goals.length === 0) return "Add a goal in Profile to see how this holding helps it.";
  if (holding.asset_class === "cash") return "This is your cash cushion. It is there for bills and surprises, not for growth.";
  const trade = { name: holding.name, amount_usd: holding.current_value, reason: "" };
  const impacts = computeGoalImpact(
    portfolio,
    [
      { ...trade, action: "sell", symbol: holding.symbol },
      { ...trade, action: "buy", symbol: "CASH_RESERVE" },
    ],
    profile.goals,
    profile.financial_context.monthly_savings_capacity,
  );
  const moved = impacts.filter((impact) => impact.delta_months !== 0);
  if (moved.length === 0) return "Moving all of it to cash would not change your goal dates, on our estimate.";
  const parts = moved.map(({ goal_name, delta_months }) => {
    const months = Math.abs(delta_months);
    return `${goal_name} about ${months} month${months === 1 ? "" : "s"} ${delta_months > 0 ? "later" : "sooner"}`;
  });
  return `If you moved all of it to cash, you would reach ${parts.join(" and ")}, on our estimate. Cash usually grows more slowly.`;
}

const VIEWS: Record<string, { bulls: string; bears: string }> = {
  equity: {
    bulls: "Owning part of a profitable company has been one of the best ways to grow money over many years.",
    bears: "One company can fall a long way and stay down. Its price can also drop for reasons that have nothing to do with you.",
  },
  debt: {
    bulls: "Bonds pay steady interest and usually fall less than stocks, so they calm the whole portfolio.",
    bears: "When interest rates rise, bond prices fall. Over a long time, bonds usually grow more slowly than stocks.",
  },
  gold: {
    bulls: "Gold often holds up when people are worried about stocks or inflation.",
    bears: "Gold pays no interest and earns no profit. It can go many years without growing.",
  },
  cash: {
    bulls: "The value stays steady and you can use it at any time.",
    bears: "Prices rise over time, so money left in cash slowly buys less.",
  },
};

export function bullsAndBears(assetClass: string): { bulls: string; bears: string } {
  return VIEWS[assetClass] ?? VIEWS.equity;
}

export type HoldingStats = { note: string; rows: Array<{ term: GlossaryTerm; value: string }> };

/** Stocks get the same example figures, clearly marked. Funds show the fee we have on file. */
export function holdingStats(holding: HoldingRow): HoldingStats | null {
  const fee = Number(holding.metadata?.expense_ratio);
  if (Number.isFinite(fee) && fee > 0) {
    const yearly = (holding.current_value * fee) / 100;
    const cost = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(yearly);
    return {
      note: `At today's value, this fee costs you about ${cost} a year.`,
      rows: [{ term: "Expense ratio", value: `${fee}% a year` }],
    };
  }
  if (holding.asset_class !== "equity") return null;
  return {
    note: "These are example figures to show what each term means. They are the same for every stock and are not live data.",
    rows: [
      { term: "P/E ratio", value: "24.7" },
      { term: "Market cap", value: "$98B" },
      { term: "Dividend yield", value: "1.8%" },
      { term: "Beta", value: "0.93" },
    ],
  };
}
