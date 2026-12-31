import { formatUsd } from "./format";

export type DayChange = {
  amount: string;
  percent: string;
  direction: "up" | "down" | "flat";
  /** Moves under 2% are normal, so they stay muted (spec 3.1). */
  tone: "muted" | "good" | "bad";
  /** Heading for the figure. */
  label: string;
  sentence: string;
};

const BIG_MOVE_PERCENT = 2;

/** A stored moment as a date in the viewer's own time zone. */
export function formatMoment(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "an earlier day";
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

/** `asOf` is when prices were last updated. Without live prices that is often not today, so the day is named. */
export function describeDayChange(value: number, percent: number, asOf: string, now = new Date()): DayChange {
  const date = formatMoment(asOf);
  const isToday = date === formatMoment(now.toISOString());
  const when = isToday ? "today" : `on ${date}`;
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
    label: isToday ? "Change on the day" : `Change on ${date}`,
    sentence:
      direction === "flat"
        ? `It barely moved ${when}.`
        : big
          ? `It was ${direction} ${amount} ${when}. That is a bigger move than usual, and there is no need to rush.`
          : `It was ${direction} ${amount} ${when}, which is a normal small move.`,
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
