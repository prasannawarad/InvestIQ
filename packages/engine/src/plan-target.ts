import type { ClassAmounts } from "./asset-classes";
import type { ScenarioName } from "./index";

/** The mix each what-if plan leans toward, in percent. These are demo assumptions, not advice. */
const SCENARIO_TARGETS: Record<ScenarioName, ClassAmounts> = {
  "market-drop-20": { equity: 55, debt: 30, gold: 10, cash: 5 },
  "market-drop-30": { equity: 45, debt: 32, gold: 13, cash: 10 },
  "inflation-stays-high": { equity: 52, debt: 23, gold: 20, cash: 5 },
  "withdraw-20-percent": { equity: 50, debt: 25, gold: 5, cash: 20 },
  "lose-job-need-emergency": { equity: 40, debt: 30, gold: 5, cash: 25 },
};
const PANIC_TARGET: ClassAmounts = { equity: 50, debt: 30, gold: 5, cash: 15 };

/** Drift aims for the user's own long-term plan. Panic and what-ifs aim for a steadier mix. */
export function resolvePlanTarget(
  source: "drift" | "scenario" | "panic",
  scenario: ScenarioName,
  longTermPlan: Record<string, number>,
): Record<string, number> {
  if (source === "panic") return PANIC_TARGET;
  return source === "scenario" ? SCENARIO_TARGETS[scenario] : longTermPlan;
}
