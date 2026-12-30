"use client";

import type { Holding } from "@investiq/data";
import type { UniverseCandidate } from "@investiq/engine";
import { computeFitScore, explainFit, getUniverseCandidateBySymbol } from "@investiq/engine";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { colors, fitScoreColor, typography } from "@investiq/ui/tokens";
import { mapDashboardToUserProfile } from "../../../../lib/engineAdapter";
import type { GlossaryTerm } from "../../../../lib/glossary";
import { bullsAndBears } from "../../../../lib/holdingInsights";
import { investiqButtonStyle, investiqCardStyle } from "../../../../lib/investiqUi";
import { useDashboard } from "../../../../lib/useDashboard";
import { JargonStat } from "../../../components/JargonStat";

const ASSET_LABELS: Record<UniverseCandidate["asset_class"], string> = {
  equity: "Stock",
  debt: "Bond fund",
  gold: "Gold fund",
  cash: "Cash fund",
};
const SIZE_LABELS = { large: "Big established", medium: "Medium growing", small: "Small growing" } as const;
const RISK_LABELS = { low: "Lower risk", medium: "Medium risk", high: "Higher risk" } as const;

function hashSeed(symbol: string): number {
  let h = 2166136261 >>> 0;
  for (const char of symbol.toUpperCase()) {
    h ^= char.charCodeAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Made-up figures for made-up companies. The same symbol always gives the same figures. */
function exampleStats(symbol: string): Array<{ term: GlossaryTerm; value: string }> {
  const h = hashSeed(symbol);
  return [
    { term: "P/E ratio", value: `${11 + (h % 38)}.${(h >>> 4) % 9}` },
    { term: "Market cap", value: `$${((h >>> 8) % 180) + 4}B` },
    { term: "Dividend yield", value: `${(((h >>> 16) % 35) / 10).toFixed(1)}%` },
    { term: "Beta", value: ((55 + (h % 72)) / 100).toFixed(2) },
  ];
}

/** The candidate as if it were a small, 5% position, so the engine can score it. */
function asHolding(candidate: UniverseCandidate): Holding {
  return {
    holding_id: `preview-${candidate.symbol}`,
    symbol: candidate.symbol,
    name: candidate.name,
    asset_class: candidate.asset_class,
    subcategory: candidate.size,
    sector: candidate.industry,
    quantity: 0,
    avg_buy_price: 1,
    current_price: 1,
    current_value: 0,
    unrealized_pnl: 0,
    unrealized_pnl_percent: 0,
    weight_in_portfolio: 5,
  };
}

function toTitleCase(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export default function PreviewDetail({ symbol }: { symbol: string }) {
  const { data } = useDashboard();
  const rawScore = useSearchParams().get("score");
  const candidate = getUniverseCandidateBySymbol(symbol);

  if (!candidate) {
    return (
      <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
        <div className="mx-auto max-w-[1100px]">
          <BackLink />
          <p className="mt-6" style={{ color: colors.textMuted }}>
            We could not find that investment. Go back and run your search again.
          </p>
        </div>
      </main>
    );
  }

  const profile = data ? mapDashboardToUserProfile(data) : null;
  const holding = asHolding(candidate);
  const fromSearch = rawScore !== null && rawScore.trim() !== "" && Number.isFinite(Number(rawScore));
  const score = fromSearch
    ? Math.max(0, Math.min(100, Math.round(Number(rawScore))))
    : profile
      ? computeFitScore(holding, profile)
      : null;
  const reasons = profile ? explainFit(holding, profile) : [];
  const views = bullsAndBears(candidate.asset_class);
  const facts = [
    ["Type", ASSET_LABELS[candidate.asset_class]],
    ["Industry", toTitleCase(candidate.industry)],
    ["Size", SIZE_LABELS[candidate.size]],
    ["Risk", RISK_LABELS[candidate.risk]],
    ["Where", candidate.location === "domestic" ? "Domestic" : "International"],
    ["Themes", candidate.keywords.map(toTitleCase).join(", ")],
  ];

  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <div className="mx-auto max-w-[1100px]">
        <BackLink />

        <header className="mt-6 mb-8 flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 gap-5">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-lg font-semibold"
              style={{ backgroundColor: colors.surfaceElevated, color: colors.text }}
              aria-hidden
            >
              {candidate.logo}
            </div>
            <div className="min-w-0">
              <h1 className="text-4xl" style={{ color: colors.text, fontFamily: typography.serif }}>
                {candidate.name}
              </h1>
              <p className="mt-2 text-sm" style={{ color: colors.textMuted }}>
                {candidate.symbol} · You do not own this yet
              </p>
              <p className="mt-3 text-sm" style={{ color: colors.amber }}>
                This is a made-up example, not a real investment you can buy.
              </p>
            </div>
          </div>

          <div className="w-full p-5 lg:min-w-[240px] lg:max-w-[360px]" style={investiqCardStyle()}>
            <div className="text-sm" style={{ color: colors.textMuted }}>
              {fromSearch ? "Match with your search" : "Fit score"}
            </div>
            <div
              className="mt-1 text-3xl"
              style={{ color: score != null ? fitScoreColor(score) : colors.textMuted, fontFamily: typography.serif }}
            >
              {score != null ? `${score}%` : "…"}
            </div>
          </div>
        </header>

        <section className="mb-8 grid gap-4 md:grid-cols-2">
          <ReasonCard title="Why it fits" empty="Nothing stands out as a strong fit." reasons={reasons.filter((r) => r.good)} />
          <ReasonCard title="Why it might not" empty="Nothing stands out as a problem." reasons={reasons.filter((r) => !r.good)} />
        </section>

        <section className="mb-8 p-6" style={investiqCardStyle()}>
          <h2 className="mb-4 text-xl" style={{ color: colors.text }}>
            At a glance
          </h2>
          <dl className="grid grid-cols-2 gap-4 text-sm md:grid-cols-3">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt style={{ color: colors.textMuted }}>{label}</dt>
                <dd style={{ color: colors.text }}>{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mb-8 grid gap-4 md:grid-cols-2">
          <TextCard title="Bulls say" text={views.bulls} />
          <TextCard title="Bears say" text={views.bears} />
        </section>

        {candidate.asset_class === "equity" ? (
          <section className="mb-8 p-6" style={investiqCardStyle()}>
            <h2 className="text-xl" style={{ color: colors.text }}>
              Key stats in plain language
            </h2>
            <p className="mt-1 mb-4 text-sm" style={{ color: colors.textMuted }}>
              These figures are made up, like the company. They are here to show what each term means.
            </p>
            <div className="grid items-start gap-4 sm:grid-cols-2">
              {exampleStats(candidate.symbol).map((row) => (
                <JargonStat key={row.term} {...row} subject={`${candidate.name} (${candidate.symbol})`} />
              ))}
            </div>
          </section>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Link href="/Kuber" style={investiqButtonStyle("secondary")}>
            Back to matches
          </Link>
          <button
            type="button"
            style={investiqButtonStyle("primary")}
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent("investiq:open-kuber", {
                  detail: { prompt: `How would ${candidate.name} (${candidate.symbol}) fit my portfolio?` },
                }),
              );
            }}
          >
            Ask Kuber about {candidate.symbol}
          </button>
        </div>
      </div>
    </main>
  );
}

function ReasonCard({ title, empty, reasons }: { title: string; empty: string; reasons: Array<{ text: string }> }) {
  return (
    <article className="p-5" style={investiqCardStyle()}>
      <h2 className="mb-2" style={{ color: colors.text }}>
        {title}
      </h2>
      <ul className="space-y-1.5 text-sm" style={{ color: colors.textMuted }}>
        {reasons.length > 0 ? reasons.map((reason) => <li key={reason.text}>{reason.text}</li>) : <li>{empty}</li>}
      </ul>
    </article>
  );
}

function TextCard({ title, text }: { title: string; text: string }) {
  return (
    <article className="p-5" style={investiqCardStyle()}>
      <h2 className="mb-2" style={{ color: colors.text }}>
        {title}
      </h2>
      <p className="text-sm" style={{ color: colors.textMuted }}>
        {text}
      </p>
    </article>
  );
}

function BackLink() {
  return (
    <Link href="/Kuber" className="text-sm hover:underline" style={{ color: colors.textMuted }}>
      ← Back to Kuber
    </Link>
  );
}
