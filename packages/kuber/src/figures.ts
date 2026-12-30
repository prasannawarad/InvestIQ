/**
 * Guardrail: the engine owns the numbers, the model only words them.
 * Finds every dollar, percent and month figure in a piece of narration and checks it against
 * the figures the engine and the portfolio actually contain.
 *
 * It does not check which holding a figure is attached to, or fractions written as words ("half").
 */
import type { RebalanceRecommendation } from "@investiq/data";
import type { KuberContext } from "./types";

type Kind = "usd" | "percent" | "months";
/** `step` is the precision the figure was written to: 1 for "$300", 0.1 for "4.2%", 1000 for "$22k". */
type Figure = { kind: Kind; value: number; step: number };
export type AllowedFigures = Record<Kind, number[]>;

export type ScenarioSummary = { scenario: string; projected_total_value: number };

const SCALES: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
const WORDS: Record<string, number> = Object.fromEntries([
  ..."zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen"
    .split(" ")
    .map((word, i) => [word, i]),
  ..."twenty thirty forty fifty sixty seventy eighty ninety".split(" ").map((word, i) => [word, (i + 2) * 10]),
]);

const NUMBER = String.raw`(\d[\d,]*(?:\.\d+)?)(?:\s?(k|m|bn?|thousand|million|billion)\b)?`;
const RANGE = String.raw`(?:(?<![$\d.,])${NUMBER}\s?(?:-|to)\s?)?${NUMBER}`;
const WORD = `(?:${[...Object.keys(WORDS), "hundred", "thousand", "million"].join("|")})`;
const SPELLED = String.raw`\b(${WORD}(?:(?:[\s-]|\sand\s)${WORD})*)[\s-]`;

const PATTERNS: Array<{ kind: Kind; regex: RegExp; factor?: number }> = [
  { kind: "usd", regex: new RegExp(String.raw`(?:\$|\busd)\s?${NUMBER}(?:\s?(?:-|to)\s?\$?${NUMBER}(?![\d,.]*\s?(?:%|percent|months?)))?`, "g") },
  { kind: "usd", regex: new RegExp(String.raw`${RANGE}\s?(?:us )?(?:dollars?|bucks|usd)\b`, "g") },
  { kind: "usd", regex: new RegExp(String.raw`${RANGE}\s?(?:cents?\b|¢)`, "g"), factor: 0.01 },
  { kind: "percent", regex: new RegExp(String.raw`${RANGE}[\s-]?(?:%|percent|per cent|pp\b|points?\b)`, "g") },
  { kind: "months", regex: new RegExp(String.raw`${RANGE}[\s-]?months?\b`, "g") },
];
const SPELLED_PATTERNS: Array<{ kind: Kind; regex: RegExp }> = [
  { kind: "usd", regex: new RegExp(`${SPELLED}(?:dollars?|bucks)\\b`, "g") },
  { kind: "percent", regex: new RegExp(`${SPELLED}(?:percent|per cent)`, "g") },
  { kind: "months", regex: new RegExp(`${SPELLED}months?\\b`, "g") },
];

function wordsToNumber(phrase: string): number {
  let total = 0;
  let current = 0;
  for (const word of phrase.split(/[\s-]+/)) {
    if (word === "and") continue;
    if (word === "hundred") current = (current || 1) * 100;
    else if (word in SCALES) {
      total += (current || 1) * SCALES[word];
      current = 0;
    } else current += WORDS[word];
  }
  return total + current;
}

export function extractFigures(text: string): Figure[] {
  const clean = text
    .toLowerCase()
    .replace(/[*_]/g, "")
    .replace(/[\u00a0\u202f\u2009]/g, " ")
    .replace(/[\u2010-\u2015\u2212]/g, "-");
  const figures: Figure[] = [];

  for (const { kind, regex, factor = 1 } of PATTERNS) {
    for (const match of clean.matchAll(regex)) {
      // Each pattern captures (digits, scale) pairs.
      for (let i = 1; i < match.length; i += 2) {
        const digits = match[i]?.replace(/,/g, "");
        if (!digits) continue;
        const scale = (match[i + 1] ? SCALES[match[i + 1]] : 1) * factor;
        const decimals = digits.split(".")[1]?.length ?? 0;
        figures.push({ kind, value: Number(digits) * scale, step: scale * 10 ** -decimals });
      }
    }
  }
  for (const { kind, regex } of SPELLED_PATTERNS) {
    for (const match of clean.matchAll(regex)) {
      figures.push({ kind, value: wordsToNumber(match[1]), step: 1 });
    }
  }
  return figures;
}

function matches(figure: Figure, actual: number): boolean {
  const gap = Math.abs(figure.value - Math.abs(actual));
  if (gap <= figure.step / 2 + 1e-9) return true;
  // "About $22,000" for $22,300 is fair rounding: a round number of dollars, within two percent.
  return figure.kind === "usd" && figure.value >= 100 && figure.value % 10 === 0 && gap <= Math.abs(actual) * 0.02;
}

/** Figures in `text` that nothing in `allowed` backs up. Empty means the text is safe to show. */
export function unsupportedFigures(text: string, allowed: AllowedFigures): Figure[] {
  return extractFigures(text).filter((figure) => !allowed[figure.kind].some((actual) => matches(figure, actual)));
}

export function collectAllowedFigures(
  recommendation: RebalanceRecommendation,
  scenario?: ScenarioSummary,
  context?: KuberContext,
): AllowedFigures {
  const { trades, before_allocation: before, after_allocation: after, tax_cost_usd: tax, fees_usd: fees } = recommendation;
  const totalOf = (action: "buy" | "sell") =>
    trades.filter((t) => t.action === action).reduce((sum, t) => sum + t.amount_usd, 0);

  const usd = [...trades.map((t) => t.amount_usd), totalOf("buy"), totalOf("sell"), tax, fees, tax + fees];
  const percent = Object.keys({ ...before, ...after }).flatMap((k) => {
    const [from, to] = [before[k] ?? 0, after[k] ?? 0];
    return [from, to, to - from];
  });
  const months = recommendation.goal_impacts.map((g) => g.delta_months);

  const scenarioName = scenario?.scenario ?? recommendation.scenario_name;
  const scenarioPercent = scenarioName?.match(/\d+/)?.[0];
  if (scenarioPercent) percent.push(Number(scenarioPercent));
  if (scenario) usd.push(scenario.projected_total_value);

  if (context) {
    const { userProfile, portfolio, marketContext } = context;
    const s = portfolio.summary;
    usd.push(s.total_value, s.total_invested, s.total_returns, s.day_change_value);
    percent.push(s.returns_percent, s.day_change_percent, portfolio.allocation.drift_from_target);
    percent.push(...Object.values(portfolio.allocation.by_asset_class));
    percent.push(...Object.values(portfolio.allocation.target_allocation));
    percent.push(marketContext.macro_context.interest_rate, marketContext.macro_context.inflation_rate);
    if (scenario && s.total_value > 0) {
      const change = scenario.projected_total_value - s.total_value;
      usd.push(change);
      percent.push((change / s.total_value) * 100);
    }
    for (const h of portfolio.holdings) {
      usd.push(h.current_value, h.unrealized_pnl);
      percent.push(h.weight_in_portfolio, h.unrealized_pnl_percent);
    }
    for (const g of userProfile.goals) {
      usd.push(g.target_amount, g.current_progress, g.target_amount - g.current_progress);
      if (g.target_amount > 0) percent.push((g.current_progress / g.target_amount) * 100);
    }
    const money = userProfile.financial_context;
    usd.push(money.annual_income, money.monthly_savings_capacity);
    months.push(money.emergency_fund_months);
  }
  return { usd, percent, months };
}

/** Thrown when narration contains a figure we cannot trace; the caller switches to the engine's own text. */
export class UnverifiedFigureError extends Error {
  readonly reason = "unverified_numbers";
  constructor() {
    super("Narration contained a figure that is not in the engine result");
  }
}

/**
 * Holds text back until a sentence is complete, checks it, then lets it through.
 * So the reader never sees a wrong figure, at the cost of streaming by sentence instead of by word.
 */
export async function* verifiedSentences(tokens: AsyncIterable<string>, allowed: AllowedFigures): AsyncGenerator<string> {
  let buffer = "";
  let emitted = false;
  const check = (sentence: string) => {
    if (unsupportedFigures(sentence, allowed).length > 0) throw new UnverifiedFigureError();
    return sentence;
  };
  for await (const token of tokens) {
    buffer += token;
    let match: RegExpMatchArray | null;
    while ((match = buffer.match(/^[\s\S]*?[.!?]["'”’)]*\s+/))) {
      buffer = buffer.slice(match[0].length);
      yield check(match[0]);
      emitted = true;
    }
  }
  // A last sentence with no full stop was cut off by the token limit, so drop it if there is anything else.
  if (buffer.trim() && (!emitted || /[.!?]["'”’)]*\s*$/.test(buffer))) yield check(buffer);
}
