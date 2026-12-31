/** Plain words for when a goal is reached at the user's real savings rate. */
import type { GoalImpact } from "@investiq/data";
import { formatUsd } from "./format";

export function spanText(months: number): string {
  if (months < 24) return `${months} month${months === 1 ? "" : "s"}`;
  return `${Math.round(months / 12)} years`;
}

export function shiftText(deltaMonths: number): string {
  if (deltaMonths === 0) return "no real change";
  const months = Math.abs(deltaMonths);
  return `about ${months} month${months === 1 ? "" : "s"} ${deltaMonths > 0 ? "later" : "sooner"}`;
}

export function paceText({ monthly_saving, months_needed, months_left }: GoalImpact): string {
  if (months_needed === 0) return "You have already saved enough for this one.";
  const rate = `At ${formatUsd(monthly_saving)} a month`;
  if (months_needed === null) return `${rate}, this goal is out of reach for now. Saving more or a smaller target would change that.`;
  const when = `${rate}, it takes about ${spanText(months_needed)}`;
  if (months_left > 0 && months_needed <= months_left) return `${when}, which is in time for your date.`;
  return `${when}. Your date is ${months_left > 0 ? `in about ${spanText(months_left)}` : "already past"}, so you would need to save more, move the date or lower the target.`;
}

/** Shown under the goal lines, so nobody has to guess where the dates come from. */
export function assumptionText(monthlySavings: number, laterGoals: boolean): string {
  const base = `This assumes you save ${formatUsd(monthlySavings)} a month (from your Profile), shared between your goals by priority, and that the money grows at the average pace of your mix.`;
  return laterGoals ? `${base} Dates move later because steadier investments usually grow more slowly than stocks, not because of the tax.` : base;
}
