import type {
  Portfolio,
  Holding,
  UserProfile,
  Goal,
  Trade,
  GoalImpact,
  RebalanceRecommendation,
} from "@investiq/data";
import { ASSET_CLASSES, PLAIN_NAMES, getStarterHolding, type AssetClass, type ClassAmounts } from "./asset-classes";
import { goalImpacts, monthsBetween } from "./goal-impact";
import { classCents, planTrades, toUsd, type RebalanceSource } from "./plan-trades";
import { INVEST_UNIVERSE, type UniverseCandidate } from "./universe";

export type { UniverseCandidate } from "./universe";
export { getStarterHolding, type AssetClass, type StarterHolding } from "./asset-classes";
export { FLAT_TAX_RATE, type RebalanceSource } from "./plan-trades";
export { resolvePlanTarget } from "./plan-target";

/** Resolve mock-universe meta for discovery commits (symbols from `generateMatches`). */
export function getUniverseCandidateBySymbol(symbol: string): UniverseCandidate | undefined {
  const s = symbol.trim().toUpperCase();
  return INVEST_UNIVERSE.find((c) => c.symbol.toUpperCase() === s);
}

// ---------------------------------------------------------------------------
// Scenarios
// ---------------------------------------------------------------------------

export type ScenarioName =
  | "market-drop-20"
  | "market-drop-30"
  | "inflation-stays-high"
  | "withdraw-20-percent"
  | "lose-job-need-emergency";

export interface ScenarioResult {
  scenario: ScenarioName;
  projected_total_value: number;
  projected_allocation: Record<string, number>;
  needs_action: boolean;
  human_summary: string; // engine-generated one-liner; Kuber rephrases
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeAllocation(classValues: Record<AssetClass, number>): Record<string, number> {
  const total = Object.values(classValues).reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    return { equity: 0, debt: 0, gold: 0, cash: 0 };
  }

  return {
    equity: round2((classValues.equity / total) * 100),
    debt: round2((classValues.debt / total) * 100),
    gold: round2((classValues.gold / total) * 100),
    cash: round2((classValues.cash / total) * 100),
  };
}

/** Holdings are the truth. The saved percentages are only used when there are no holdings. */
function getClassValues(portfolio: Portfolio): Record<AssetClass, number> {
  const cents = classCents(portfolio.holdings);
  if (Object.values(cents).some((value) => value > 0)) {
    return { equity: toUsd(cents.equity), debt: toUsd(cents.debt), gold: toUsd(cents.gold), cash: toUsd(cents.cash) };
  }
  const total = Number(portfolio.summary.total_value ?? 0);
  const share = (key: AssetClass) => (Number(portfolio.allocation.by_asset_class[key] ?? 0) / 100) * total;
  return { equity: share("equity"), debt: share("debt"), gold: share("gold"), cash: share("cash") };
}

function tradeAssetClass(symbol: string, portfolio: Portfolio): AssetClass {
  const holding = portfolio.holdings.find((item) => item.symbol === symbol);
  return holding?.asset_class ?? getStarterHolding(symbol)?.asset_class ?? "equity";
}

export function simulateScenario(
  portfolio: Portfolio,
  scenario: ScenarioName
): ScenarioResult {
  const originalTotal = Number(portfolio.summary.total_value ?? 0);
  const classValues = getClassValues(portfolio);
  const nextClassValues = { ...classValues };

  if (scenario === "market-drop-20") {
    nextClassValues.equity *= 0.8;
    nextClassValues.debt *= 0.95;
    nextClassValues.gold *= 1.08;
  } else if (scenario === "market-drop-30") {
    nextClassValues.equity *= 0.7;
    nextClassValues.debt *= 0.92;
    nextClassValues.gold *= 1.12;
  } else if (scenario === "inflation-stays-high") {
    nextClassValues.debt *= 0.93;
    nextClassValues.gold *= 1.1;
  } else if (scenario === "withdraw-20-percent") {
    nextClassValues.equity *= 0.8;
    nextClassValues.debt *= 0.8;
    nextClassValues.gold *= 0.8;
    nextClassValues.cash *= 0.8;
  } else if (scenario === "lose-job-need-emergency") {
    nextClassValues.equity *= 0.9;
    nextClassValues.debt *= 0.97;
    nextClassValues.gold *= 1.04;

    const stressedTotal =
      nextClassValues.equity + nextClassValues.debt + nextClassValues.gold + nextClassValues.cash;
    const emergencyNeed = originalTotal * 0.2;
    const postEmergency = Math.max(0, stressedTotal - emergencyNeed);
    const scale = stressedTotal <= 0 ? 1 : postEmergency / stressedTotal;
    nextClassValues.equity *= scale;
    nextClassValues.debt *= scale;
    nextClassValues.gold *= scale;
    nextClassValues.cash *= scale;
  }

  const projectedTotal =
    nextClassValues.equity + nextClassValues.debt + nextClassValues.gold + nextClassValues.cash;
  const projectedAllocation = normalizeAllocation(nextClassValues);
  const lossPercent = originalTotal <= 0 ? 0 : ((projectedTotal - originalTotal) / originalTotal) * 100;

  const needsAction =
    scenario === "market-drop-30" ||
    scenario === "lose-job-need-emergency" ||
    lossPercent <= -10 ||
    (scenario === "withdraw-20-percent" && projectedTotal < originalTotal * 0.85);

  const humanSummary =
    scenario === "market-drop-20"
      ? `Portfolio may drop about ${Math.abs(lossPercent).toFixed(1)}% in this scenario; avoid panic trading.`
      : scenario === "market-drop-30"
        ? `This is a severe drawdown scenario with about ${Math.abs(lossPercent).toFixed(1)}% decline.`
        : scenario === "inflation-stays-high"
          ? "Sticky inflation may pressure debt while gold can cushion part of the impact."
          : scenario === "withdraw-20-percent"
            ? "A 20% withdrawal reduces compounding power; prioritize liquidity before new risk."
            : "Emergency stress indicates liquidity risk; raise cash buffer and reduce concentrated risk.";

  return {
    scenario,
    projected_total_value: round2(projectedTotal),
    projected_allocation: projectedAllocation,
    needs_action: needsAction,
    human_summary: humanSummary,
  };
}

// ---------------------------------------------------------------------------
// Rebalance
// ---------------------------------------------------------------------------

function valuesAfter(portfolio: Portfolio, trades: Trade[]): ClassAmounts {
  const values = getClassValues(portfolio);
  for (const trade of trades) {
    const key = tradeAssetClass(trade.symbol, portfolio);
    values[key] = Math.max(0, values[key] + (trade.action === "sell" ? -trade.amount_usd : trade.amount_usd));
  }
  return values;
}

/** Suggests trades that close part of the gap to `target`. See `plan-trades.ts` for the rules. */
export function recommendRebalance(
  portfolio: Portfolio,
  target: Record<string, number>,
  source: RebalanceSource,
  money?: { goals: Goal[]; monthlySavings: number }
): RebalanceRecommendation {
  const { trades, taxCents } = planTrades(portfolio, target, source);
  return {
    source,
    trades,
    before_allocation: normalizeAllocation(getClassValues(portfolio)),
    after_allocation: normalizeAllocation(valuesAfter(portfolio, trades)),
    tax_cost_usd: toUsd(taxCents),
    fees_usd: 0,
    goal_impacts: money ? computeGoalImpact(portfolio, trades, money.goals, money.monthlySavings) : [],
    rationale_summary:
      source === "panic"
        ? "A few careful moves toward a steadier mix."
        : source === "scenario"
          ? "Moves that would leave the portfolio better prepared if this happened."
          : "Brings the mix back to the long-term plan.",
  };
}

// ---------------------------------------------------------------------------
// Fit score
// ---------------------------------------------------------------------------

function fitParts(holding: Holding, userProfile: UserProfile) {
  const tolerance = userProfile.risk_profile.risk_tolerance;
  const desiredRisk = tolerance === "low" ? 35 : tolerance === "high" ? 75 : 55;
  const holdingRisk =
    holding.asset_class === "equity" ? 75 : holding.asset_class === "gold" ? 55 : holding.asset_class === "debt" ? 35 : 20;
  const riskAlignment = clamp(100 - Math.abs(desiredRisk - holdingRisk) * 1.4, 0, 100);

  const now = new Date();
  const nearestGoalMonths = userProfile.goals.reduce((min, goal) => {
    const months = monthsBetween(now, goal.target_date);
    return Math.min(min, months > 0 ? months : min);
  }, Number.POSITIVE_INFINITY);

  let horizonFit = 85;
  if (nearestGoalMonths <= 36) {
    horizonFit = holding.asset_class === "equity" ? 55 : holding.asset_class === "debt" ? 90 : holding.asset_class === "gold" ? 78 : 72;
  } else if (nearestGoalMonths <= 84) {
    horizonFit = holding.asset_class === "equity" ? 84 : holding.asset_class === "debt" ? 84 : holding.asset_class === "gold" ? 80 : 70;
  } else {
    horizonFit = holding.asset_class === "equity" ? 94 : holding.asset_class === "debt" ? 78 : holding.asset_class === "gold" ? 74 : 62;
  }

  const maxSingleHolding =
    tolerance === "low" ? 10 : tolerance === "high" ? 24 : 16;
  const concentrationFit =
    holding.weight_in_portfolio <= maxSingleHolding
      ? 100
      : clamp(100 - (holding.weight_in_portfolio - maxSingleHolding) * 5, 20, 100);

  const diversificationFit =
    holding.sector === "diversified" || holding.asset_class === "debt" || holding.asset_class === "gold" ? 88 : 72;

  return { desiredRisk, holdingRisk, riskAlignment, nearestGoalMonths, horizonFit, maxSingleHolding, concentrationFit, diversificationFit };
}

export function computeFitScore(holding: Holding, userProfile: UserProfile): number {
  const { riskAlignment, horizonFit, concentrationFit, diversificationFit } = fitParts(holding, userProfile);
  const score =
    riskAlignment * 0.4 +
    horizonFit * 0.3 +
    concentrationFit * 0.2 +
    diversificationFit * 0.1;

  return Math.round(clamp(score, 0, 100));
}

export interface FitReason {
  good: boolean;
  text: string;
}

/** Why a holding scores the way it does, in plain words. Uses the same parts as `computeFitScore`. */
export function explainFit(holding: Holding, userProfile: UserProfile): FitReason[] {
  const parts = fitParts(holding, userProfile);
  const months = parts.nearestGoalMonths;
  const riskGood = parts.riskAlignment >= 80;
  const sizeGood = parts.concentrationFit === 100;

  const reasons: FitReason[] = [
    {
      good: riskGood,
      text: riskGood
        ? "Its ups and downs are close to the risk level you chose."
        : parts.holdingRisk > parts.desiredRisk
          ? "It usually swings more than the risk level you chose."
          : "It is steadier than the risk level you chose, so it may also grow more slowly.",
    },
    {
      good: sizeGood,
      text: sizeGood
        ? "It is not too big a part of your portfolio."
        : `It is over ${parts.maxSingleHolding}% of your portfolio, so a lot depends on this one holding.`,
    },
  ];
  if (Number.isFinite(months)) {
    const years = Math.max(1, Math.round(months / 12));
    const when = `about ${years} year${years === 1 ? "" : "s"} away`;
    const horizonGood = parts.horizonFit >= 78;
    reasons.push({
      good: horizonGood,
      text: horizonGood
        ? `It suits your nearest goal, which is ${when}.`
        : `Your nearest goal is ${when}, and this is not an ideal place for money you need by then.`,
    });
  }
  return reasons;
}

/** Why the user's stocks score lower than they might expect. Null when a near goal is not the reason. */
export function explainStockFit(holdings: Holding[], userProfile: UserProfile): string | null {
  const stocks = holdings.filter((holding) => holding.asset_class === "equity");
  if (stocks.length === 0 || fitParts(stocks[0], userProfile).horizonFit >= 78) return null;
  const now = new Date();
  const soonest = userProfile.goals
    .filter((goal) => monthsBetween(now, goal.target_date) > 0)
    .sort((a, b) => a.target_date.localeCompare(b.target_date))[0];
  if (!soonest) return null;
  const scores = stocks.map((stock) => computeFitScore(stock, userProfile));
  const [low, high] = [Math.min(...scores), Math.max(...scores)];
  return (
    `Your stocks score ${low === high ? low : `${low} to ${high}`} because your goal "${soonest.name}" is due in ${soonest.target_date.slice(0, 4)}. ` +
    "Stocks can swing a lot in a few years, so they suit that goal less well. This is not a reason to sell on its own."
  );
}

// ---------------------------------------------------------------------------
// Portfolio health — aggregate of per-holding fit, allocation alignment, breadth
// ---------------------------------------------------------------------------

export interface PortfolioHealth {
  score: number;
  verdict: "Strong" | "Good" | "Needs attention";
  components: {
    avg_fit: number;
    allocation_fit: number;
    diversification: number;
    total_drift_pp: number;
  };
}

export function computePortfolioHealth(
  portfolio: Portfolio,
  userProfile: UserProfile,
): PortfolioHealth {
  const holdings = portfolio.holdings ?? [];
  const totalValue = holdings.reduce(
    (sum, h) => sum + Number(h.current_value ?? 0),
    0,
  );

  let avgFit = 70;
  if (totalValue > 0) {
    const weightedFit = holdings.reduce((sum, h) => {
      const fit = computeFitScore(h, userProfile);
      const weight = Number(h.current_value ?? 0) / totalValue;
      return sum + fit * weight;
    }, 0);
    avgFit = clamp(weightedFit, 0, 100);
  }

  const current = portfolio.allocation.by_asset_class as Record<string, number>;
  const target = portfolio.allocation.target_allocation as Record<string, number>;
  let totalDrift = 0;
  for (const ac of ASSET_CLASSES) {
    const c = Number(current[ac] ?? 0);
    const t = Number(target[ac] ?? 0);
    totalDrift += Math.abs(c - t);
  }
  const allocationFit = clamp(100 - totalDrift * 2, 0, 100);

  const meaningful = ASSET_CLASSES.filter(
    (ac) => Number(current[ac] ?? 0) >= 5,
  ).length;
  const diversification =
    meaningful >= 4 ? 100 : meaningful === 3 ? 90 : meaningful === 2 ? 65 : 35;

  const score = Math.round(
    clamp(avgFit * 0.6 + allocationFit * 0.3 + diversification * 0.1, 0, 100),
  );

  const verdict: PortfolioHealth["verdict"] =
    score >= 80 ? "Strong" : score >= 70 ? "Good" : "Needs attention";

  return {
    score,
    verdict,
    components: {
      avg_fit: Math.round(avgFit),
      allocation_fit: Math.round(allocationFit),
      diversification: Math.round(diversification),
      total_drift_pp: Math.round(totalDrift * 10) / 10,
    },
  };
}

// ---------------------------------------------------------------------------
// Goal impact
// ---------------------------------------------------------------------------

/** Only the change in mix matters here. Tax is left out because it is tiny next to the goals. */
export function computeGoalImpact(
  portfolio: Portfolio,
  trades: Trade[],
  goals: Goal[],
  monthlySavings: number,
  today = new Date()
): GoalImpact[] {
  return goalImpacts(goals, monthlySavings, getClassValues(portfolio), valuesAfter(portfolio, trades), today);
}

export type DiscoveryFilters = {
  money_to_invest: number;
  per_position_cap: number;
  industries: string[];
  sizes: Array<"small" | "medium" | "large">;
  risk: "low" | "medium" | "high";
  asset_classes: Array<"equity" | "debt" | "gold" | "cash">;
  geography: Array<"domestic" | "international">;
  keywords: string[];
};

export type MatchCandidate = {
  symbol: string;
  name: string;
  logo: string;
  industry: string;
  size: "small" | "medium" | "large";
  location: "domestic" | "international";
  match_score: number;
  why_match: string[];
};

function riskDistance(a: "low" | "medium" | "high", b: "low" | "medium" | "high"): number {
  const map = { low: 1, medium: 2, high: 3 };
  return Math.abs(map[a] - map[b]);
}

function keywordMatchScore(candidate: UniverseCandidate, filters: DiscoveryFilters): number {
  if (filters.keywords.length === 0) return 70;
  const keys = filters.keywords.map((item) => item.toLowerCase());
  const hits = keys.filter((key) => candidate.keywords.some((word) => word.includes(key))).length;
  return clamp((hits / keys.length) * 100, 0, 100);
}

export function generateMatches(
  filters: DiscoveryFilters,
  userProfile: UserProfile,
  portfolio: Portfolio
): MatchCandidate[] {
  const currentAllocation = portfolio.allocation.by_asset_class as Record<string, number>;
  const targetAllocation = portfolio.allocation.target_allocation as Record<string, number>;
  const sectorWeight = portfolio.holdings.reduce<Record<string, number>>((acc, holding) => {
    acc[holding.sector] = (acc[holding.sector] ?? 0) + holding.weight_in_portfolio;
    return acc;
  }, {});

  const effectiveRisk = filters.risk || userProfile.risk_profile.risk_tolerance;
  const underweights = ASSET_CLASSES.reduce<Record<string, number>>((acc, key) => {
    acc[key] = Math.max(0, Number(targetAllocation[key] ?? 0) - Number(currentAllocation[key] ?? 0));
    return acc;
  }, {});

  const scored = INVEST_UNIVERSE.map((candidate) => {
    const industryScore =
      filters.industries.length === 0
        ? 70
        : filters.industries.map((item) => item.toLowerCase()).includes(candidate.industry)
          ? 100
          : 35;
    const sizeScore =
      filters.sizes.length === 0 ? 70 : filters.sizes.includes(candidate.size) ? 100 : 30;
    const riskScore = [100, 60, 25][riskDistance(candidate.risk, effectiveRisk)];
    const diversificationScore =
      sectorWeight[candidate.industry] == null
        ? 100
        : sectorWeight[candidate.industry] <= 10
          ? 90
          : sectorWeight[candidate.industry] <= 20
            ? 70
            : 45;
    const keywordsScore = keywordMatchScore(candidate, filters);

    let score =
      industryScore * 0.3 +
      sizeScore * 0.2 +
      riskScore * 0.2 +
      diversificationScore * 0.2 +
      keywordsScore * 0.1;

    if (filters.asset_classes.length > 0 && !filters.asset_classes.includes(candidate.asset_class)) {
      score -= 25;
    }
    if (filters.geography.length > 0 && !filters.geography.includes(candidate.location)) {
      score -= 12;
    }

    score += Math.min(10, underweights[candidate.asset_class] ?? 0);
    score = clamp(score, 0, 100);

    const why = [
      industryScore >= 80 ? "In an industry you picked" : "Spreads your money across more industries",
      riskScore >= 80
        ? "Fits your comfort with risk"
        : riskScore >= 60
          ? "A little outside your usual comfort with risk"
          : "Well outside your usual comfort with risk",
      (underweights[candidate.asset_class] ?? 0) > 0
        ? `You have less in ${PLAIN_NAMES[candidate.asset_class]} than your plan calls for`
        : `You already have enough in ${PLAIN_NAMES[candidate.asset_class]} for your plan`,
    ];

    return {
      symbol: candidate.symbol,
      name: candidate.name,
      logo: candidate.logo,
      industry: candidate.industry,
      size: candidate.size,
      location: candidate.location,
      match_score: Math.round(score),
      why_match: why,
    } satisfies MatchCandidate;
  });

  const sorted = scored.sort((a, b) => b.match_score - a.match_score);
  return sorted.slice(0, Math.min(10, Math.max(6, sorted.length)));
}
