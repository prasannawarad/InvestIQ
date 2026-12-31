export const ASSET_CLASSES = ["equity", "debt", "gold", "cash"] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];
export type ClassAmounts = Record<AssetClass, number>;

/** The words people see. */
export const PLAIN_NAMES: Record<AssetClass, string> = { equity: "stocks", debt: "bonds", gold: "gold", cash: "cash" };

export interface StarterHolding {
  symbol: string;
  name: string;
  asset_class: AssetClass;
  subcategory: string;
  sector: string;
}

/** Bought when a plan needs an asset class the user does not own yet. Placeholders, not real funds. */
const STARTERS: Record<AssetClass, StarterHolding> = {
  equity: { symbol: "EQUITY_BASKET", name: "Stock fund", asset_class: "equity", subcategory: "index_fund", sector: "diversified" },
  debt: { symbol: "DEBT_BASKET", name: "Bond fund", asset_class: "debt", subcategory: "bond_fund", sector: "fixed_income" },
  gold: { symbol: "GOLD_BASKET", name: "Gold fund", asset_class: "gold", subcategory: "gold_etf", sector: "commodities" },
  cash: { symbol: "CASH_RESERVE", name: "Cash reserve", asset_class: "cash", subcategory: "money_market", sector: "cash" },
};

export function starterFor(assetClass: AssetClass): StarterHolding {
  return STARTERS[assetClass];
}

export function getStarterHolding(symbol: string): StarterHolding | undefined {
  return Object.values(STARTERS).find((starter) => starter.symbol === symbol);
}
