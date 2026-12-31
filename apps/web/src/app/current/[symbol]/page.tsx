"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Check, Minus } from "lucide-react";
import { colors, fitScoreColor, typography } from "@investiq/ui/tokens";
import { computeFitScore, explainFit } from "@investiq/engine";
import { mapDashboardToPortfolio, mapDashboardToUserProfile } from "../../../lib/engineAdapter";
import { formatUsd } from "../../../lib/format";
import {
  boughtLabel,
  bullsAndBears,
  costBasisText,
  goalText,
  holdingStats,
  sizeLabel,
  taxText,
} from "../../../lib/holdingInsights";
import { investiqButtonStyle, investiqCardStyle } from "../../../lib/investiqUi";
import { LoadStatus } from "../../components/LoadStatus";
import { useDashboard } from "../../../lib/useDashboard";
import { decodeSymbol } from "../../../lib/decodeSymbol";
import { JargonStat } from "../../components/JargonStat";

export default function HoldingDetailPage() {
  const { symbol } = useParams<{ symbol: string }>();
  const { data, failed } = useDashboard();
  const wanted = decodeSymbol(symbol).toLowerCase();
  const holding = data?.holdings.find((item) => item.symbol.toLowerCase() === wanted);

  if (!data || !holding) {
    return (
      <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
        <BackLink />
        <div className="mt-6">
          {data ? (
            <p style={{ color: colors.textMuted }}>You do not own this one. It may have been sold in a rebalance.</p>
          ) : (
            <LoadStatus failed={failed} what="this holding" loading="Loading holding details..." />
          )}
        </div>
      </main>
    );
  }

  const portfolio = mapDashboardToPortfolio(data);
  const profile = mapDashboardToUserProfile(data);
  const typed = portfolio.holdings.find((item) => item.symbol === holding.symbol)!;
  const fitScore = computeFitScore(typed, profile);
  const views = bullsAndBears(holding.asset_class);
  const stats = holdingStats(holding);
  const bought = boughtLabel(holding);
  const facts: Array<[string, string]> = [
    ["Position size", `${holding.weight_in_portfolio.toFixed(1)}% of your portfolio`],
    ["Current value", formatUsd(holding.current_value)],
    ["What you paid", costBasisText(holding)],
    ["Tax if you sell", taxText(holding)],
    ["Your goals", goalText(holding, portfolio, profile)],
  ];

  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <div className="mx-auto max-w-[1100px]">
        <BackLink />

        <header className="mt-6 mb-8 flex flex-col items-start justify-between gap-6 lg:flex-row">
          <div className="min-w-0">
            <h1 className="text-4xl" style={{ color: colors.text, fontFamily: typography.serif }}>
              {holding.name}
            </h1>
            <p className="mt-2 text-sm" style={{ color: colors.textMuted }}>
              {[sizeLabel(holding.subcategory), bought].filter(Boolean).join(" · ")}
            </p>
          </div>

          <div className="w-full p-5 lg:min-w-[280px] lg:max-w-[380px]" style={investiqCardStyle()}>
            <div className="text-sm" style={{ color: colors.textMuted }}>
              Fit score
            </div>
            <div className="mt-1 text-3xl" style={{ color: fitScoreColor(fitScore), fontFamily: typography.serif }}>
              {fitScore}%
            </div>
            <ul className="mt-3 space-y-2 text-xs" style={{ color: colors.textMuted }}>
              {explainFit(typed, profile).map((reason) => (
                <li key={reason.text} className="flex gap-2">
                  {reason.good ? (
                    <Check className="h-4 w-4 shrink-0" style={{ color: colors.green }} aria-label="Good fit" />
                  ) : (
                    <Minus className="h-4 w-4 shrink-0" style={{ color: colors.amber }} aria-label="Weaker fit" />
                  )}
                  <span>{reason.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </header>

        <section className="mb-8 p-6" style={investiqCardStyle()}>
          <h2 className="mb-4 text-xl" style={{ color: colors.text }}>
            How this fits your portfolio
          </h2>
          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt style={{ color: colors.textMuted }}>{label}</dt>
                <dd style={{ color: colors.text }}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mb-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          <article className="p-5" style={investiqCardStyle()}>
            <h2 className="mb-2" style={{ color: colors.text }}>
              Bulls say
            </h2>
            <p className="text-sm" style={{ color: colors.textMuted }}>
              {views.bulls}
            </p>
          </article>
          <article className="p-5" style={investiqCardStyle()}>
            <h2 className="mb-2" style={{ color: colors.text }}>
              Bears say
            </h2>
            <p className="text-sm" style={{ color: colors.textMuted }}>
              {views.bears}
            </p>
          </article>
        </section>

        {stats ? (
          <section className="mb-8 p-6" style={investiqCardStyle()}>
            <h2 className="text-xl" style={{ color: colors.text }}>
              Key stats in plain language
            </h2>
            <p className="mt-1 mb-4 text-sm" style={{ color: colors.textMuted }}>
              {stats.note}
            </p>
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
              {stats.rows.map((row) => (
                <JargonStat key={row.term} {...row} subject={`${holding.name} (${holding.symbol})`} />
              ))}
            </div>
          </section>
        ) : null}

        <button
          type="button"
          style={investiqButtonStyle("primary")}
          onClick={() => {
            window.dispatchEvent(new CustomEvent("investiq:open-kuber", { detail: { prompt: `Tell me about ${holding.name}` } }));
          }}
        >
          Ask Kuber about {holding.symbol}
        </button>
      </div>
    </main>
  );
}

function BackLink() {
  return (
    <Link href="/current" className="text-sm hover:underline" style={{ color: colors.textMuted }}>
      ← Back to Current
    </Link>
  );
}
