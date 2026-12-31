/**
 * Guardrail: the engine owns the numbers, the model only words them.
 * Finds the figures in a piece of narration and checks them against the engine result and the portfolio.
 * When it cannot tell, it says no: the reader then gets the engine's own summary, which is always safe.
 *
 * It is a filter, not a proof. A real figure used in the wrong place can still pass, for example a holding's
 * value called something else, and so can a wrong claim with no figure in it.
 */
import type { RebalanceRecommendation } from "@investiq/data";
import type { KuberContext } from "./types";

/** Durations are kept in months. A count is a number with no unit, such as "13 holdings" or a year. */
type Kind = "usd" | "percent" | "months" | "count";
/** `step` is the precision the figure was written to: 1 for "$300", 0.1 for "4.2%", 1000 for "$22k". */
type Figure = { kind: Kind; value: number; step: number; start: number; end: number };
type Shift = { names: string[]; from: number; to: number };

export type AllowedFigures = Record<Kind, number[]> & {
  /** "from A% to B%" and "from $A to $B" must match one of these, in this order. */
  percentShifts: Shift[];
  usdShifts: Shift[];
  goals: Array<{ names: string[]; delta: number }>;
  trades: Array<{ action: "buy" | "sell"; names: string[]; amount: number }>;
  /** Amounts the text may say someone loses. */
  losses: number[];
  tax?: number;
  fees?: number;
  yearlyRates: number[];
};

export function allowedFigures(part: Partial<AllowedFigures>): AllowedFigures {
  return {
    usd: [], percent: [], months: [], count: [],
    percentShifts: [], usdShifts: [], goals: [], trades: [], yearlyRates: [], losses: [],
    ...part,
  };
}

export type ScenarioSummary = { scenario: string; projected_total_value: number };

const SCALES: Record<string, number> = { k: 1e3, grand: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };
const WORDS: Record<string, number> = Object.fromEntries([
  ..."zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen"
    .split(" ")
    .map((word, i) => [word, i]),
  ..."twenty thirty forty fifty sixty seventy eighty ninety".split(" ").map((word, i) => [word, (i + 2) * 10]),
]);

const NUMBER = String.raw`(\d[\d,]*(?:\.\d+)?)(?:\s?(k|m|bn?|grand|thousand|million|billion)\b)?`;
const RANGE = String.raw`(?:(?<![$\d.,])${NUMBER}\s?(?:-|to)\s?)?${NUMBER}`;
const WORD = `(?:${[...Object.keys(WORDS), "hundred", "thousand", "million", "grand"].join("|")})`;
const SPELLED = String.raw`\b(${WORD}(?:(?:[\s-]|\sand\s)${WORD})*)`;
const DOLLARS = String.raw`(?:dollars?|bucks|usd)\b`;
const PERCENT = String.raw`(?:%|percent|per[\s-]cent|pct\b|pp\b|(?:percentage )?points?\b)`;

const UNITS: Array<{ kind: Kind; unit: string; factor?: number }> = [
  { kind: "usd", unit: String.raw`\s?(?:us )?${DOLLARS}` },
  { kind: "usd", unit: String.raw`\s?(?:cents?\b|¢)`, factor: 0.01 },
  { kind: "percent", unit: String.raw`[\s-]?${PERCENT}` },
  { kind: "months", unit: String.raw`[\s-]?months?\b` },
  { kind: "months", unit: String.raw`[\s-]?(?:years?|yrs?)\b`, factor: 12 },
];
const DIGIT_PATTERNS = [
  { kind: "usd" as Kind, factor: 1, regex: new RegExp(String.raw`(?:\$|\busd)\s?${NUMBER}(?:\s?(?:-|to)\s?\$?${NUMBER}(?![\d,.]*\s?(?:%|p|months?|years?)))?`, "g") },
  { kind: "usd" as Kind, factor: 1, regex: /(?<![$\d.,])(\d[\d,]*(?:\.\d+)?)\s?(k|grand)\b/g },
  ...UNITS.map(({ kind, unit, factor = 1 }) => ({ kind, factor, regex: new RegExp(RANGE + unit, "g") })),
];
const SPELLED_PATTERNS = UNITS.map(({ kind, unit, factor = 1 }) => ({ kind, factor, regex: new RegExp(`${SPELLED}${unit}`, "g") }));

/** Wording we cannot check, or numbers broken up so that they read differently from how they parse. */
const UNSURE = [
  /[€£¥₹]|&#?\w+;/, // other currencies, HTML entities
  /\d\s+\d|\d\.\d+\.\d|\d,\d{1,2}(?!\d)|\d,\d{4}/, // "$5,0 00", "1.2.3", "2,54"
  /\b(?:half|halves|doubl\w*|tripl\w*|twice|\w*fold)\b|\d\s?x\b/,
  /\b(?:an?|one|two|three)[\s-](?:third|quarter|fifth|tenth)s?\b/,
  /\b(?:few|several|couple of|dozens?|tens of|hundreds of|thousands of)\s(?:hundred|thousand|dollars|percent|months|years|weeks|days|of dollars)\b/,
  /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine)\s(?:in|out of)\s(?:\d+|ten|hundred)\b/,
  new RegExp(String.raw`(?:\d|\b${WORD})[\s-](?:weeks?|days?|hours?)\b`), // the engine never works in these
  /\ban?\s(?:week|day|month|year)\s(?:later|sooner|earlier|longer)|\bby\san?\s(?:week|month|year)\b/,
  new RegExp(String.raw`\b(?:hundred|thousand|million|grand)\b(?!\s(?:and\s)?(?:${WORD}|(?:us )?${DOLLARS}|${PERCENT}))`),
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

/** Lower case, plain digits and spaces, and no names that contain a number. */
function tidy(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u00ad\u200b-\u200f\u2060\ufeff*_]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/s&p 500|nasdaq 100|russell 2000|401\(?k\)?/g, "index");
}

export function extractFigures(text: string): Figure[] {
  const clean = tidy(text);
  const figures: Figure[] = [];
  let rest = clean;

  for (const { kind, regex, factor } of DIGIT_PATTERNS) {
    for (const match of clean.matchAll(regex)) {
      const [start, end] = [match.index, match.index + match[0].length];
      rest = rest.slice(0, start) + " ".repeat(end - start) + rest.slice(end);
      // Each pattern captures (digits, scale) pairs.
      for (let i = 1; i < match.length; i += 2) {
        const digits = match[i]?.replace(/,/g, "");
        if (!digits) continue;
        const scale = (match[i + 1] ? SCALES[match[i + 1]] : 1) * factor;
        const decimals = digits.split(".")[1]?.length ?? 0;
        figures.push({ kind, value: Number(digits) * scale, step: scale * 10 ** -decimals, start, end });
      }
    }
  }
  for (const { kind, regex, factor } of SPELLED_PATTERNS) {
    for (const match of clean.matchAll(regex)) {
      figures.push({ kind, value: wordsToNumber(match[1]) * factor, step: factor, start: match.index, end: match.index + match[0].length });
    }
  }
  for (const match of rest.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    figures.push({ kind: "count", value: Number(match[0].replace(/,/g, "")), step: 0, start: match.index, end: match.index + match[0].length });
  }
  return figures;
}

function near(figure: Figure, actual: number): boolean {
  const gap = Math.abs(figure.value - Math.abs(actual));
  if (gap <= figure.step / 2 + 1e-9) return true;
  // "About $22,000" for $22,300 is fair rounding: a round number of dollars, within two percent.
  return figure.kind === "usd" && figure.value >= 100 && figure.value % 10 === 0 && gap <= Math.abs(actual) * 0.02;
}

const mentions = (text: string, names: string[]) => names.some((name) => new RegExp(String.raw`\b${name}`).test(text));

/** "from A to B" in the wrong order, or a pair that belongs to nothing. `before` holds the sentence up to A. */
function wrongShift(a: Figure, b: Figure, before: string, shifts: Shift[]): boolean {
  if (shifts.length === 0) return false;
  const named = shifts.filter((shift) => mentions(before, shift.names));
  return !(named.length > 0 ? named : shifts).some((shift) => near(a, shift.from) && near(b, shift.to));
}

/** Checks what the words around a figure claim about it. Returns true when the claim is wrong. */
function wrongClaim(figure: Figure, clean: string, allowed: AllowedFigures): boolean {
  const before = clean.slice(0, figure.start);
  const after = clean.slice(figure.end);

  if (figure.kind === "months") {
    const direction = after.match(/^\s*(later|longer|sooner|earlier|closer|nearer|faster|quicker)/)?.[1];
    if (!direction) return false;
    const sign = /later|longer/.test(direction) ? 1 : -1;
    const last = allowed.goals
      .map((goal) => ({ goal, at: Math.max(...goal.names.map((name) => before.lastIndexOf(name))) }))
      .filter(({ at }) => at >= 0)
      .sort((x, y) => y.at - x.at)[0];
    const goals = last ? [last.goal] : allowed.goals;
    return !goals.some(({ delta }) => delta * sign > 0 && near(figure, delta));
  }

  if (figure.kind === "percent") {
    return /^\s*(?:a|per|each|every)\s(?:year|month)|^\s*(?:annual|yearly)/.test(after) && !allowed.yearlyRates.some((rate) => near(figure, rate));
  }

  if (figure.kind !== "usd") return false;
  const cost = before.match(/\b(tax|fees?)(?: cost)?\s(?:is|are|will be|would be|comes? to|of)\s(?:only |just |about |around |roughly |minus )*$/)?.[1] ?? after.match(/^\s(?:in|of) (?:estimated )?(tax|fees?)\b/)?.[1];
  const actual = cost === "tax" ? allowed.tax : cost ? allowed.fees : undefined;
  if (actual !== undefined) return !near(figure, actual);

  const losing = /\b(?:los(?:e|es|ing|t)|loss of|(?:down|falls?|drops?) by)\s(?:only |just |about |around |roughly )*$/.test(before);
  if (losing && allowed.losses.length > 0) return !allowed.losses.some((loss) => near(figure, loss));

  const verb = before.match(/\b(sell|buy|add)(?:ing|s)?\s(?:only |just |about |around |roughly )*$/)?.[1];
  if (!verb || allowed.trades.length === 0) return false;
  const side = allowed.trades.filter((trade) => trade.action === (verb === "sell" ? "sell" : "buy"));
  const object = after.match(/^\s(?:of|in|into|to|from)\s([^,.;$]*)/)?.[1] ?? "";
  const everyone = allowed.trades.filter((trade) => mentions(object, trade.names));
  const named = side.filter((trade) => everyone.includes(trade));
  if (everyone.length > 0 && named.length === 0) return true;
  const pool = named.length > 0 ? named : side;
  return ![...pool.map((t) => t.amount), pool.reduce((sum, t) => sum + t.amount, 0)].some((amount) => near(figure, amount));
}

/** "Closer" is also used for the target mix, so words like it only count when the sentence is about a goal. */
function saysSooner(clean: string, { goals }: AllowedFigures): boolean {
  if (/\b(?:sooner|earlier)\b/.test(clean)) return true;
  const aboutGoals = /\b(?:goals?|retire\w*|months?|years?)\b/.test(clean) || goals.some((goal) => mentions(clean, goal.names));
  const rest = clean.replace(/\b(?:closer|nearer) to (?:your |the |its )?(?:[\w-]+ )?(?:target|plan|mix|balance)\b/g, "");
  return aboutGoals && /\b(?:closer|nearer|faster|quicker|(?:mov\w+|bring\w*|brought|pull\w*) (?:\w+ ){0,4}forward|speed\w* up|shorten\w*)\b/.test(rest);
}

/** Everything in `text` that nothing in `allowed` backs up. Empty means no problem was found. */
export function unsupportedFigures(text: string, allowed: AllowedFigures): string[] {
  const clean = tidy(text);
  const problems = UNSURE.flatMap((pattern) => clean.match(pattern)?.[0] ?? []);
  const figures = extractFigures(text).sort((a, b) => a.start - b.start);
  const say = (figure: Figure) => clean.slice(figure.start, figure.end).trim();

  for (const figure of figures) {
    if (!allowed[figure.kind].some((actual) => near(figure, actual)) || wrongClaim(figure, clean, allowed)) problems.push(say(figure));
  }
  for (let i = 1; i < figures.length; i += 1) {
    const [a, b] = [figures[i - 1], figures[i]];
    if (a.kind !== b.kind || (a.kind !== "percent" && a.kind !== "usd")) continue;
    // "from $5,000 to $4,996" is one match with two figures; "from 65% to 57%" is two matches.
    const joined = a.start === b.start || /^ (?:down |up )?to (?:about |around |roughly )?$/.test(clean.slice(a.end, b.start));
    if (!joined || !/\bfrom (?:about |around |roughly )?$/.test(clean.slice(0, a.start))) continue;
    if (wrongShift(a, b, clean.slice(0, a.start), a.kind === "percent" ? allowed.percentShifts : allowed.usdShifts)) problems.push(`${say(a)} to ${say(b)}`);
  }
  if (allowed.goals.length > 0 && !allowed.goals.some((goal) => goal.delta < 0) && saysSooner(clean, allowed)) problems.push("sooner");
  return problems;
}

const CLASS_WORDS: Record<string, string[]> = { equity: ["stock"], debt: ["bond"], gold: ["gold"], cash: ["cash"] };
const COMMON_WORDS = new Set(["goal", "fund", "down", "payment", "company", "corporation", "total", "market", "shares", "trust"]);

/** The words that identify a goal or holding in a sentence: "House down payment" gives "house". */
function keyWords(name: string): string[] {
  return name.toLowerCase().split(/[^a-z]+/).filter((word) => word.length > 3 && !COMMON_WORDS.has(word));
}

export function collectAllowedFigures(
  recommendation: RebalanceRecommendation,
  scenario?: ScenarioSummary,
  context?: KuberContext,
): AllowedFigures {
  const { trades, before_allocation: before, after_allocation: after, tax_cost_usd: tax, fees_usd: fees } = recommendation;
  const totalOf = (action: "buy" | "sell") =>
    trades.filter((t) => t.action === action).reduce((sum, t) => sum + t.amount_usd, 0);
  const classOf = (symbol: string) => context?.portfolio.holdings.find((h) => h.symbol === symbol)?.asset_class;
  const classes = Object.keys({ ...before, ...after });

  const allowed = allowedFigures({
    usd: [...trades.map((t) => t.amount_usd), totalOf("buy"), totalOf("sell"), tax, fees, tax + fees],
    percent: classes.flatMap((k) => [before[k] ?? 0, after[k] ?? 0, (after[k] ?? 0) - (before[k] ?? 0)]),
    percentShifts: classes.map((k) => ({ names: CLASS_WORDS[k] ?? [], from: before[k] ?? 0, to: after[k] ?? 0 })),
    months: recommendation.goal_impacts.flatMap((g) => [g.delta_months, g.months_needed ?? 0, g.months_left]),
    goals: recommendation.goal_impacts.map((g) => ({ names: keyWords(g.goal_name), delta: g.delta_months })),
    count: [trades.length, recommendation.goal_impacts.length],
    trades: trades.map((t) => ({
      action: t.action,
      names: [...keyWords(t.name), ...(CLASS_WORDS[classOf(t.symbol) ?? ""] ?? [])],
      amount: t.amount_usd,
    })),
    tax,
    fees,
  });
  const { usd, percent, months, count, usdShifts, yearlyRates, losses } = allowed;
  usd.push(...recommendation.goal_impacts.map((g) => g.monthly_saving));

  const scenarioName = scenario?.scenario ?? recommendation.scenario_name;
  const scenarioPercent = scenarioName?.match(/\d+/)?.[0];
  if (scenarioPercent) percent.push(Number(scenarioPercent));
  if (scenario) usd.push(scenario.projected_total_value);

  if (context) {
    const { userProfile, portfolio, marketContext } = context;
    const s = portfolio.summary;
    const macro = marketContext.macro_context;
    const totalAfter = s.total_value - tax - fees;
    usd.push(s.total_value, totalAfter, s.total_invested, s.total_returns, s.day_change_value);
    usdShifts.push({ names: [], from: s.total_value, to: totalAfter });
    losses.push(s.day_change_value, tax);
    percent.push(s.returns_percent, s.day_change_percent, portfolio.allocation.drift_from_target);
    percent.push(...Object.values(portfolio.allocation.target_allocation), macro.interest_rate, macro.inflation_rate);
    yearlyRates.push(macro.interest_rate, macro.inflation_rate);
    count.push(portfolio.holdings.length, userProfile.goals.length);
    if (scenario && s.total_value > 0) {
      const change = scenario.projected_total_value - s.total_value;
      usd.push(change);
      losses.push(change);
      usdShifts.push({ names: [], from: s.total_value, to: scenario.projected_total_value });
      percent.push((change / s.total_value) * 100);
    }
    for (const h of portfolio.holdings) {
      usd.push(h.current_value, h.unrealized_pnl);
      percent.push(h.weight_in_portfolio, h.unrealized_pnl_percent);
    }
    for (const g of userProfile.goals) {
      usd.push(g.target_amount, g.current_progress, g.target_amount - g.current_progress);
      if (g.target_amount > 0) percent.push((g.current_progress / g.target_amount) * 100);
      count.push(Number(g.target_date.slice(0, 4)));
    }
    const money = userProfile.financial_context;
    usd.push(money.annual_income, money.monthly_savings_capacity);
    months.push(money.emergency_fund_months);
  }
  return allowed;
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
 * So a sentence with a figure we cannot trace is not shown, at the cost of streaming by sentence instead of by word.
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
