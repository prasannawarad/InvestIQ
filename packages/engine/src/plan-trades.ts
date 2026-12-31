/**
 * Turns "too much here, too little there" into trades.
 * Works in whole cents, so sales always equal purchases plus tax and fees exactly.
 */
import type { Holding, Portfolio, Trade } from "@investiq/data";
import { ASSET_CLASSES, PLAIN_NAMES, starterFor, type AssetClass, type ClassAmounts } from "./asset-classes";

export type RebalanceSource = "drift" | "scenario" | "panic";

/** One flat rate on the gain for every sale. Real tax depends on income, holding time and state. */
export const FLAT_TAX_RATE = 0.15;

/** `trigger`: how far off, in points, before we suggest anything. `share`: how much of the gap to close at once. */
const RULES: Record<RebalanceSource, { trigger: number; share: number }> = {
  drift: { trigger: 5, share: 1 },
  scenario: { trigger: 5, share: 0.85 },
  panic: { trigger: 3, share: 0.6 },
};
/** Gaps under one point are not worth a trade. */
const SMALLEST_GAP = 1;
const SMALLEST_MOVE_CENTS = 100;

export const toCents = (usd: number) => Math.round(usd * 100);
export const toUsd = (cents: number) => cents / 100;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function classCents(holdings: Holding[]): ClassAmounts {
  const totals: ClassAmounts = { equity: 0, debt: 0, gold: 0, cash: 0 };
  for (const holding of holdings) totals[holding.asset_class] += Math.max(0, toCents(holding.current_value));
  return totals;
}

/** Splits an amount by weight. The last part takes the rounding, so nothing is lost. */
function split(total: number, weights: number[]): number[] {
  const all = sum(weights);
  let left = total;
  return weights.map((weight, i) => {
    const part = i === weights.length - 1 ? left : Math.min(left, Math.round((total * weight) / all));
    left -= part;
    return part;
  });
}

function largestFirst(portfolio: Portfolio, assetClass: AssetClass): Holding[] {
  return portfolio.holdings
    .filter((holding) => holding.asset_class === assetClass && toCents(holding.current_value) > 0)
    .sort((a, b) => b.current_value - a.current_value || a.symbol.localeCompare(b.symbol));
}

/** Sells up to half of each holding, largest first. The share only goes above half when the class needs it. */
function sellFrom(portfolio: Portfolio, assetClass: AssetClass, amount: number, source: RebalanceSource): Trade[] {
  const holdings = largestFirst(portfolio, assetClass);
  const shareCap = Math.max(0.5, amount / sum(holdings.map((h) => toCents(h.current_value))));
  const trades: Trade[] = [];
  let left = amount;
  for (const holding of holdings) {
    if (left <= 0) break;
    const value = toCents(holding.current_value);
    let part = Math.min(left, Math.ceil(value * shareCap), value);
    if (left - part < SMALLEST_MOVE_CENTS && left <= value) part = left; // no trade for loose change
    left -= part;
    const percent = Math.round((part / value) * 100);
    const why =
      source === "drift"
        ? `You have more in ${PLAIN_NAMES[assetClass]} than your plan calls for.`
        : source === "panic"
          ? `Less in ${PLAIN_NAMES[assetClass]} means a further fall would hurt less.`
          : `Less in ${PLAIN_NAMES[assetClass]} would leave you better prepared if this happened.`;
    const size = percent >= 100 ? "This sells all of it." : `This sells about ${percent}% of it and keeps the rest.`;
    trades.push({ action: "sell", symbol: holding.symbol, name: holding.name, amount_usd: toUsd(part), reason: `${why} ${size}` });
  }
  return trades;
}

/** Stock purchases are spread over this many holdings, so one company never takes the whole amount. */
const STOCKS_PER_PURCHASE = 4;
const SMALLEST_SPREAD_CENTS = 5000;

/** Funds: adds to the largest one. Stocks: splits evenly over the smallest ones. Starts a holding if there is none. */
function buyInto(portfolio: Portfolio, assetClass: AssetClass, amount: number, source: RebalanceSource): Trade[] {
  const holdings = largestFirst(portfolio, assetClass);
  const count = Math.max(1, Math.min(STOCKS_PER_PURCHASE, holdings.length, Math.floor(amount / SMALLEST_SPREAD_CENTS)));
  const picks =
    holdings.length === 0
      ? [starterFor(assetClass)]
      : assetClass === "equity"
        ? holdings.slice(-count).reverse()
        : holdings.slice(0, 1);
  const plain = PLAIN_NAMES[assetClass];
  const reason =
    source === "drift"
      ? `You have less in ${plain} than your plan calls for. This brings it closer.`
      : assetClass === "cash"
        ? "More cash means you can pay for things without selling in a hurry."
        : `More in ${plain} would help cushion you if ${source === "panic" ? "markets stay rough" : "this happened"}.`;
  return split(amount, picks.map(() => 1)).map((part, i) => ({
    action: "buy",
    symbol: picks[i].symbol,
    name: picks[i].name,
    amount_usd: toUsd(part),
    reason,
  }));
}

/** Flat tax on the part of each sale that is gain. Losses are not used to lower the tax. */
export function estimateTaxCents(portfolio: Portfolio, sells: Trade[]): number {
  return Math.round(
    sum(
      sells.map((trade) => {
        const holding = portfolio.holdings.find((h) => h.symbol === trade.symbol);
        if (!holding || holding.current_value <= 0) return 0;
        const gainShare = Math.min(1, Math.max(0, holding.unrealized_pnl / holding.current_value));
        return toCents(trade.amount_usd) * gainShare * FLAT_TAX_RATE;
      }),
    ),
  );
}

export function planTrades(
  portfolio: Portfolio,
  target: Record<string, number>,
  source: RebalanceSource,
): { trades: Trade[]; taxCents: number } {
  const nothing = { trades: [], taxCents: 0 };
  const current = classCents(portfolio.holdings);
  const total = sum(Object.values(current));
  const wanted = ASSET_CLASSES.map((key) => Math.max(0, Number(target[key]) || 0));
  if (total <= 0 || sum(wanted) <= 0) return nothing;

  const { trigger, share } = RULES[source];
  const gaps = ASSET_CLASSES.map((assetClass, i) => {
    const cents = current[assetClass] - (wanted[i] / sum(wanted)) * total;
    return { assetClass, cents, points: (cents / total) * 100 };
  });
  if (!gaps.some((gap) => Math.abs(gap.points) >= trigger - 1e-9)) return nothing;

  const over = gaps.filter((gap) => gap.points >= SMALLEST_GAP);
  // A plan for bad times never adds stocks, even for someone who holds very few.
  const under = gaps.filter((gap) => gap.points <= -SMALLEST_GAP && (source === "drift" || gap.assetClass !== "equity"));
  const move = Math.floor(share * Math.min(sum(over.map((g) => g.cents)), sum(under.map((g) => -g.cents))));
  if (over.length === 0 || under.length === 0 || move < SMALLEST_MOVE_CENTS) return nothing;

  const sells = split(move, over.map((g) => g.cents)).flatMap((amount, i) =>
    sellFrom(portfolio, over[i].assetClass, amount, source),
  );
  const taxCents = estimateTaxCents(portfolio, sells);
  const buys = split(move - taxCents, under.map((g) => -g.cents)).flatMap((amount, i) =>
    buyInto(portfolio, under[i].assetClass, amount, source),
  );
  return { trades: [...sells, ...buys].filter((trade) => trade.amount_usd > 0), taxCents };
}
