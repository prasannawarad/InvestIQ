/** A made-up path from what the user put in to today's value. We store no price history, so the page says it is an example. */
export const PERIODS = ["1M", "3M", "YTD", "1Y", "All"] as const;
export type Period = (typeof PERIODS)[number];

const ALL_DAYS = 730;
const STEPS = 12;

/** Date of each point. Long periods step by whole months, so no month label appears twice. */
function dateOf(stepsAgo: number, period: Period, asOf: Date): Date {
  const [year, month, day] = [asOf.getFullYear(), asOf.getMonth(), asOf.getDate()];
  if (stepsAgo === 0) return new Date(year, month, day);
  if (period === "1Y") return new Date(year, month - stepsAgo, 1);
  if (period === "All") return new Date(year, month - 2 * stepsAgo, 1);
  const sinceNewYear = Math.round((asOf.getTime() - new Date(year, 0, 1).getTime()) / 86_400_000);
  const days = period === "1M" ? 30 : period === "3M" ? 91 : Math.max(STEPS, sinceNewYear);
  return new Date(year, month, day - Math.round((days * stepsAgo) / STEPS));
}

export function exampleHistory(invested: number, today: number, period: Period, asOf: Date) {
  const long = period === "1Y" || period === "All";
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const date = dateOf(STEPS - i, period, asOf);
    const daysAgo = (asOf.getTime() - date.getTime()) / 86_400_000;
    const x = i === STEPS ? 1 : Math.max(0, 1 - daysAgo / ALL_DAYS);
    // A gentle wobble that is zero at both ends, so the line starts and finishes on real numbers.
    const progress = x + 0.6 * Math.sin(x * 11) * x * (1 - x);
    return {
      month: date.toLocaleDateString("en-US", long ? { month: "short", year: "numeric" } : { month: "short", day: "numeric" }),
      value: Math.round(invested + (today - invested) * progress),
    };
  });
}
