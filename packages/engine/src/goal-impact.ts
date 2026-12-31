/** How a new mix moves the date each goal is reached, using what the user really saves each month. */
import type { Goal, GoalImpact } from "@investiq/data";
import { ASSET_CLASSES, type AssetClass, type ClassAmounts } from "./asset-classes";

/** Average yearly growth we assume per class. Simple round numbers for a demo, not a forecast. */
const YEARLY_GROWTH: Record<AssetClass, number> = { equity: 0.08, debt: 0.06, gold: 0.04, cash: 0.01 };
const PRIORITY_SHARES: Record<Goal["priority"], number> = { high: 3, medium: 2, low: 1 };
/** Beyond a century we call a goal out of reach. */
const MAX_MONTHS = 1200;

/** Splits monthly savings between unfinished goals: a high priority gets 3 shares, medium 2, low 1. */
export function splitSavings(goals: Goal[], monthlySavings: number): number[] {
  const shares = goals.map((g) => (g.current_progress >= g.target_amount ? 0 : PRIORITY_SHARES[g.priority]));
  const all = shares.reduce((sum, share) => sum + share, 0);
  return shares.map((share) => (all === 0 ? 0 : (monthlySavings * share) / all));
}

function yearlyGrowth(mix: ClassAmounts): number {
  const total = ASSET_CLASSES.reduce((sum, key) => sum + mix[key], 0);
  return total <= 0 ? 0 : ASSET_CLASSES.reduce((sum, key) => sum + (mix[key] / total) * YEARLY_GROWTH[key], 0);
}

function monthsToReach(goal: Goal, monthly: number, growth: number): number | null {
  let saved = goal.current_progress;
  for (let month = 0; month <= MAX_MONTHS; month += 1) {
    if (saved >= goal.target_amount) return month;
    saved = saved * (1 + growth / 12) + monthly;
  }
  return null;
}

/** Calendar months from one date to another, never below zero. */
export function monthsBetween(from: Date, toIso: string): number {
  const to = new Date(toIso);
  if (Number.isNaN(to.getTime()) || to <= from) return 0;
  const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  return Math.max(0, to.getUTCDate() > from.getUTCDate() ? months + 1 : months);
}

export function goalImpacts(
  goals: Goal[],
  monthlySavings: number,
  before: ClassAmounts,
  after: ClassAmounts,
  today: Date,
): GoalImpact[] {
  const monthly = splitSavings(goals, Math.max(0, monthlySavings));
  return goals.map((goal, i) => {
    const was = monthsToReach(goal, monthly[i], yearlyGrowth(before));
    const now = monthsToReach(goal, monthly[i], yearlyGrowth(after));
    return {
      goal_id: goal.goal_id,
      goal_name: goal.name,
      delta_months: was === null || now === null ? 0 : now - was,
      monthly_saving: Math.round(monthly[i] * 100) / 100,
      months_needed: now,
      months_left: monthsBetween(today, goal.target_date),
    };
  });
}
