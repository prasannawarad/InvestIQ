import { formatUsd } from "./format";

export type DayChange = {
  amount: string;
  percent: string;
  direction: "up" | "down" | "flat";
  /** Moves under 2% are normal, so they stay muted (spec 3.1). */
  tone: "muted" | "good" | "bad";
  sentence: string;
};

const BIG_MOVE_PERCENT = 2;

export function describeDayChange(value: number, percent: number): DayChange {
  const dollars = Math.round(Math.abs(value));
  const direction = dollars === 0 ? "flat" : value > 0 ? "up" : "down";
  const sign = direction === "up" ? "+" : direction === "down" ? "\u2212" : "";
  const big = Math.abs(percent) >= BIG_MOVE_PERCENT;
  const amount = formatUsd(dollars);

  return {
    amount: `${sign}${amount}`,
    percent: `${sign}${Math.abs(percent).toFixed(2)}%`,
    direction,
    tone: !big || direction === "flat" ? "muted" : direction === "up" ? "good" : "bad",
    sentence:
      direction === "flat"
        ? "It has barely moved today."
        : big
          ? `It is ${direction} ${amount} today. That is a bigger move than usual, and there is no need to rush.`
          : `It is ${direction} ${amount} today, which is a normal small move.`,
  };
}

const HEALTH_SENTENCES: Record<string, string> = {
  Strong: "Your portfolio is healthy.",
  Good: "Your portfolio is in good shape.",
  "Needs attention": "Your portfolio could use a look.",
};

export function healthSentence(verdict: string): string {
  return HEALTH_SENTENCES[verdict] ?? HEALTH_SENTENCES.Good;
}
