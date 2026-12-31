import type { RebalanceRecommendation } from "@investiq/data";
import type { ScenarioSummary } from "./figures";

const CLASS_NAMES: Record<string, string> = { equity: "stocks", debt: "bonds", gold: "gold", cash: "cash" };

const usd = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);

function joinList(items: string[]): string {
  return items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** What-ifs where the plan prepares cash for a later withdrawal. */
const BUILDS_CASH = ["withdraw-20-percent", "lose-job-need-emergency"];

function goalSentence(goals: RebalanceRecommendation["goal_impacts"]): string {
  if (goals.length === 0) return "";
  const moved = goals.filter((g) => g.delta_months !== 0);
  if (moved.length === 0) return "Your goal dates stay the same.";
  const parts = moved.map((g) => {
    const months = Math.abs(g.delta_months);
    return `${g.goal_name} about ${months} month${months === 1 ? "" : "s"} ${g.delta_months > 0 ? "later" : "sooner"}`;
  });
  const why = moved.every((g) => g.delta_months > 0) ? " That is because steadier investments usually grow more slowly than stocks." : "";
  return `On our estimate, you would reach ${joinList(parts)}.${why}`;
}

/** Plain-language summary written by code from the engine result. Used whenever the model cannot narrate. */
export function describeRecommendation(rec: RebalanceRecommendation, scenario?: ScenarioSummary): string {
  const lines: string[] = [];
  if (scenario) {
    const worth = usd(scenario.projected_total_value);
    lines.push(
      scenario.scenario === "withdraw-20-percent"
        ? `If you took out 20%, about ${worth} would be left.`
        : `If this happened, your portfolio would be worth about ${worth}.`,
    );
  }

  if (rec.trades.length === 0) {
    lines.push("Your mix is close to your plan, so there is nothing to change right now.");
    return lines.join(" ");
  }

  if (rec.source === "panic") lines.push("These are small moves toward a steadier mix.");
  if (scenario && BUILDS_CASH.includes(scenario.scenario)) {
    lines.push("This plan gets cash ready first. It does not take any money out.");
  }
  lines.push(`The suggestion is to ${joinList(rec.trades.map((t) => `${t.action} ${usd(t.amount_usd)} of ${t.name}`))}.`.replace(/\.\.$/, ".")); // "JPMorgan Chase & Co." already ends in one

  const shift = Object.keys(CLASS_NAMES)
    .map((key) => ({ key, from: Math.round(rec.before_allocation[key] ?? 0), to: Math.round(rec.after_allocation[key] ?? 0) }))
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from))[0];
  if (shift.from !== shift.to) {
    lines.push(`That takes ${CLASS_NAMES[shift.key]} from ${shift.from}% to ${shift.to}% of your portfolio.`);
  }

  lines.push(`Estimated tax is ${usd(rec.tax_cost_usd)} and fees are ${usd(rec.fees_usd)}.`);
  const goals = goalSentence(rec.goal_impacts);
  if (goals) lines.push(goals);
  lines.push("Nothing changes until you confirm.");
  return lines.join(" ");
}
