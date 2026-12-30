"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { colors, typography } from "@investiq/ui/tokens";
import { investiqButtonStyle, investiqCardStyle, investiqFilterChipStyle, investiqOutlineCtaStyle } from "../../lib/investiqUi";
import { HoldingCard } from "../components/HoldingCard";
import { JourneyAreaChart } from "../components/investiq/JourneyAreaChart";
import { KuberOrb } from "../components/investiq/KuberOrb";
import { PortfolioStatDeck } from "../components/investiq/PortfolioStatDeck";
import { describeDayChange, healthSentence } from "../../lib/dayChange";
import { formatUsd } from "../../lib/format";
import { formatDay } from "../../lib/profileForm";
import type { HoldingRow, MarketEventRow, SupabaseDashboardData } from "../../lib/supabaseData";
import { useDashboard } from "../../lib/useDashboard";
import { mapDashboardToPortfolio, mapDashboardToUserProfile } from "../../lib/engineAdapter";
import { computeFitScore, computePortfolioHealth } from "@investiq/engine";

const askKuberQuestions = [
  "Am I at risk?",
  "What should I know today?",
  "Why did my portfolio drop?",
  "Should I worry about the news?",
];

const periods = ["1M", "3M", "YTD", "1Y", "All"];

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function buildJourneyDataForPeriod(totalValue: number, period: string): { month: string; value: number }[] {
  switch (period) {
    case "1M": {
      const ratios = [0.974, 0.981, 0.986, 0.992, 0.996, 1.0];
      const labels = ["Apr 7", "Apr 11", "Apr 15", "Apr 21", "Apr 28", "May 2"];
      return labels.map((month, i) => ({ month, value: Math.round(totalValue * ratios[i]) }));
    }
    case "3M": {
      const ratios = [0.952, 0.961, 0.969, 0.974, 0.979, 0.983, 0.986, 0.990, 0.993, 0.996, 0.998, 1.0];
      const labels = ["Feb 3", "Feb 10", "Feb 17", "Feb 24", "Mar 3", "Mar 10", "Mar 17", "Mar 24", "Apr 7", "Apr 14", "Apr 21", "May 2"];
      return labels.map((month, i) => ({ month, value: Math.round(totalValue * ratios[i]) }));
    }
    case "YTD": {
      const ratios = [0.931, 0.958, 0.972, 0.986, 1.0];
      const labels = ["Jan", "Feb", "Mar", "Apr", "May"];
      return labels.map((month, i) => ({ month, value: Math.round(totalValue * ratios[i]) }));
    }
    case "All": {
      const ratios = [0.58, 0.61, 0.64, 0.68, 0.73, 0.76, 0.79, 0.81, 0.83, 0.87, 0.84, 0.9, 0.94, 0.97, 0.985, 1.0, 0.992];
      const labels = ["Jan 24", "Mar", "May", "Jul", "Sep", "Nov", "Jan 25", "Mar", "May", "Jul", "Sep", "Nov", "Jan 26", "Feb", "Mar", "Apr", "May"];
      return labels.map((month, i) => ({ month, value: Math.round(totalValue * ratios[i]) }));
    }
    default: {
      // 1Y
      const ratios = [0.81, 0.83, 0.85, 0.87, 0.86, 0.84, 0.9, 0.94, 0.97, 0.985, 1.0, 0.992];
      const labels = ["Jun 25", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan 26", "Feb", "Mar", "Apr", "May"];
      return labels.map((month, i) => ({ month, value: Math.round(totalValue * ratios[i]) }));
    }
  }
}

function periodGainLabel(totalValue: number, period: string): { amount: string; percent: string; positive: boolean } {
  const firstRatios: Record<string, number> = { "1M": 0.974, "3M": 0.952, YTD: 0.931, "1Y": 0.81, All: 0.58 };
  const firstRatio = firstRatios[period] ?? 0.81;
  const startValue = Math.round(totalValue * firstRatio);
  const gain = totalValue - startValue;
  const pct = ((gain / startValue) * 100).toFixed(2);
  const abs = formatUsd(Math.abs(gain));
  return { amount: `${gain >= 0 ? "+" : "-"}${abs}`, percent: `${gain >= 0 ? "+" : ""}${pct}%`, positive: gain >= 0 };
}

/** Ties a headline to what the user actually holds. */
function connectorFor(event: MarketEventRow | undefined, data: SupabaseDashboardData): string {
  const share = (keep: (holding: HoldingRow) => boolean) =>
    Math.round(data.holdings.filter(keep).reduce((sum, holding) => sum + holding.weight_in_portfolio, 0));
  if (event?.category === "monetary_policy") {
    return `Bonds and cash are ${share((h) => h.asset_class === "debt" || h.asset_class === "cash")}% of your portfolio, so steady rates suit you.`;
  }
  if (event?.category === "earnings") {
    return `Technology companies are about ${share((h) => h.sector === "technology")}% of your portfolio, so the effect on you is small.`;
  }
  return "Nothing here calls for a change to your plan.";
}

export default function HomePage() {
  const { data, failed } = useDashboard();
  const [period, setPeriod] = useState("1Y");
  const firstName = data?.profile.name.split(/\s+/)[0] ?? "";

  useEffect(() => {
    if (!firstName) return;
    try {
      const key = "investiq-home-celebrate";
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      toast.success(`Welcome back, ${firstName}.`);
    } catch {
      /* sessionStorage unavailable */
    }
  }, [firstName]);

  if (!data) {
    return (
      <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
        <p className="text-sm" style={{ color: failed ? colors.coral : colors.textMuted }}>
          {failed ? "We could not load your portfolio. Please refresh the page." : "Loading your portfolio..."}
        </p>
      </main>
    );
  }

  const portfolio = mapDashboardToPortfolio(data);
  const profile = mapDashboardToUserProfile(data);
  const health = computePortfolioHealth(portfolio, profile);
  const totalValue = portfolio.summary.total_value;
  const dayChange = describeDayChange(portfolio.summary.day_change_value, portfolio.summary.day_change_percent);
  const events = data.marketEvents.slice(0, 2);
  const greeting = getTimeGreeting();
  const chartData = buildJourneyDataForPeriod(totalValue, period);
  const gain = periodGainLabel(totalValue, period);

  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <div className="max-w-[1200px]">
        <section className="mb-12">
          <div className="relative mb-8 flex items-start justify-between gap-6">
            <div
              className="pointer-events-none absolute -left-4 -top-6 h-52 w-52 rounded-full opacity-[0.06] blur-3xl"
              style={{ background: colors.accent }}
            />
            <motion.div
              className="relative"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="mb-3 flex items-center gap-2">
                <span className="text-xs uppercase tracking-[0.14em]" style={{ color: colors.textMuted }}>
                  Portfolio as of {formatDay(portfolio.as_of)}
                </span>
              </div>
              <h1
                className="text-[2.5rem] leading-[1.1] sm:text-[3rem]"
                style={{ fontFamily: typography.serif, color: colors.text }}
              >
                {greeting}, {firstName}.
              </h1>
              <p className="mt-2 max-w-[440px] text-sm leading-relaxed" style={{ color: colors.textMuted }}>
                {healthSentence(health.verdict)} {dayChange.sentence}
              </p>
            </motion.div>
            <KuberOrb size="sm" className="hidden shrink-0 sm:block" />
          </div>
          <PortfolioStatDeck
            totalValueUsd={totalValue}
            dayChange={dayChange}
            healthScore={health.score}
            healthVerdict={health.verdict}
          />

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/panic"
              className="transition-opacity hover:opacity-95"
              style={{ ...investiqButtonStyle("coral"), textDecoration: "none" }}
            >
              I&apos;m freaking out
            </Link>
            <Link href="/rebalance?source=scenario" className="hover:opacity-95" style={{ ...investiqOutlineCtaStyle(), textDecoration: "none" }}>
              Run a scenario
            </Link>
          </div>
        </section>

        <section className="mb-8 p-5 sm:p-8" style={investiqCardStyle()}>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-2xl font-semibold" style={{ color: colors.text, fontFamily: typography.serif }}>
                {formatUsd(totalValue)}
              </div>
              <div className="mt-0.5 text-sm" style={{ color: gain.positive ? colors.green : colors.textMuted }}>
                {gain.amount} ({gain.percent})
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {periods.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={period === item}
                  onClick={() => setPeriod(item)}
                  style={investiqFilterChipStyle(period === item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <JourneyAreaChart data={chartData} />
          <p className="mt-3 text-xs" style={{ color: colors.textMuted }}>
            Example history for the demo, scaled to today&apos;s value. It is not a record of real performance.
          </p>
        </section>

        <section className="mb-8 p-5 sm:p-8" style={investiqCardStyle()}>
          <h2 className="mb-4 text-xl">Ask Kuber</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {askKuberQuestions.map((question) => (
              <button
                key={question}
                type="button"
                className="w-full text-center"
                style={{ ...investiqFilterChipStyle(false), padding: "12px 16px", color: colors.text }}
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("investiq:open-kuber", {
                      detail: { prompt: question },
                    })
                  )
                }
              >
                {question}
              </button>
            ))}
          </div>
        </section>

        <section className="mb-8 p-5 sm:p-8" style={investiqCardStyle()}>
          <h2 className="mb-4 text-xl">What you should know today</h2>
          <div className="space-y-4">
            {events.length === 0 ? (
              <p className="text-sm" style={{ color: colors.textMuted }}>
                Nothing new today. No news is fine news for a long-term plan.
              </p>
            ) : null}
            {events.map((event, index) => (
              <article
                key={event.id}
                className="pl-4"
                style={{ borderLeft: `4px solid ${index === 0 ? colors.accent : colors.amber}` }}
              >
                <h3 className="mb-2" style={{ color: colors.text }}>
                  {event.headline}
                </h3>
                <p className="mb-2 text-sm" style={{ color: colors.textMuted }}>
                  {event.plain_summary}
                </p>
                <p className="text-sm" style={{ color: colors.accent }}>
                  What this means for you: {connectorFor(event, data)}
                </p>
              </article>
            ))}
          </div>
        </section>

        <section className="p-5 sm:p-8" style={investiqCardStyle()}>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-xl">Your holdings</h2>
            <Link href="/current" className="flex items-center gap-1 text-sm hover:underline" style={{ color: colors.accent }}>
              See all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {portfolio.holdings.slice(0, 3).map((holding) => (
              <HoldingCard key={holding.symbol} holding={holding} fitScore={computeFitScore(holding, profile)} />
            ))}
          </div>

          <div className="mt-6">
            <Link href="/Kuber" className="text-sm hover:underline" style={{ color: colors.accent }}>
              Looking to invest more?
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
