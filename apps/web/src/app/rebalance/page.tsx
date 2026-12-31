"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { startTransition, Suspense, useEffect, useState } from "react";
import { ChevronDown, Volume2 } from "lucide-react";
import { Pie, PieChart, Cell, ResponsiveContainer, Legend } from "recharts";
import { toast } from "sonner";
import { colors, radii, typography } from "@investiq/ui/tokens";
import { investiqCardStyle, investiqFilterChipStyle, investiqTabStyle } from "../../lib/investiqUi";
import { InvestiqButton } from "../components/investiq/InvestiqButton";
import type { RebalanceRecommendation } from "@investiq/data";
import { resolvePlanTarget, type RebalanceSource, type ScenarioName, type ScenarioResult } from "@investiq/engine";
import { useAuth } from "../components/auth/AuthProvider";
import { applyRebalanceCommit } from "../../lib/applyRebalanceCommit";
import { mapDashboardToPortfolio, mapDashboardToUserProfile } from "../../lib/engineAdapter";
import type { SupabaseDashboardData } from "../../lib/supabaseData";
import { supabase } from "../../lib/supabase";
import { getDashboardData } from "../../lib/supabaseData";
import { KuberOrb } from "../components/investiq/KuberOrb";
import { describeRecommendation } from "@investiq/kuber";
import { streamNarration } from "../../lib/kuberClient";
import { assumptionText, paceText, shiftText } from "../../lib/goalPace";
import { formatUsd } from "../../lib/format";
import { useKuberVoice } from "../../lib/useKuberVoice";
import { NoRealTrades } from "../components/DemoNotice";
import { TryDemoButton } from "../components/TryDemoButton";
import { PortfolioChangedError, userMessage } from "../../lib/userError";

type Mode = "Drift" | "Scenario" | "Panic";

type Slice = { name: string; value: number; color: string };

/** A plan and everything it was made from, so Confirm can never save one plan with another plan's data. */
type RebalanceModel = {
  key: string;
  data: SupabaseDashboardData;
  recommendation: RebalanceRecommendation;
  scenario: ScenarioResult | null;
  totalBefore: number;
  totalAfter: number;
  beforeData: Slice[];
  afterData: Slice[];
  trades: RebalanceRecommendation["trades"];
  goalImpacts: RebalanceRecommendation["goal_impacts"];
  monthlySavings: number;
  taxCost: number;
  fees: number;
  /** Plain summary written by code. Shown until, or instead of, the live narration. */
  engineSummary: string;
};

function sourceFromMode(mode: Mode): RebalanceSource {
  if (mode === "Panic") return "panic";
  if (mode === "Scenario") return "scenario";
  return "drift";
}

function allocationPieData(
  allocation: Record<string, number>,
  totalValue: number
): Slice[] {
  const items: Array<{ key: string; label: string; color: string }> = [
    { key: "equity", label: "Stocks", color: colors.accent },
    { key: "debt", label: "Bonds", color: colors.green },
    { key: "gold", label: "Gold", color: colors.amber },
    { key: "cash", label: "Cash", color: colors.textMuted },
  ];

  return items.map((item) => ({
    name: item.label,
    value: (Number(allocation[item.key] ?? 0) / 100) * totalValue,
    color: item.color,
  }));
}

const scenarioOptions: Array<{ key: ScenarioName; label: string }> = [
  { key: "market-drop-20", label: "What if markets drop 20%?" },
  { key: "market-drop-30", label: "What if markets drop 30%?" },
  { key: "inflation-stays-high", label: "What if inflation stays high?" },
  { key: "withdraw-20-percent", label: "What if I take out 20%?" },
  { key: "lose-job-need-emergency", label: "What if I lose my job?" },
];

function isScenarioName(value: string): value is ScenarioName {
  return scenarioOptions.some((option) => option.key === value);
}

/** Parses `name` query (e.g. `market-drop-20`) per PROJECT_SPEC deep links. */
function scenarioFromQuery(raw: string | null): ScenarioName | null {
  if (raw == null || raw.trim() === "") return null;
  try {
    const decoded = decodeURIComponent(raw.trim());
    return isScenarioName(decoded) ? decoded : null;
  } catch {
    return isScenarioName(raw.trim()) ? (raw.trim() as ScenarioName) : null;
  }
}

function RebalancePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [mode, setMode] = useState<Mode>("Drift");
  const [selectedScenario, setSelectedScenario] = useState<ScenarioName>("market-drop-20");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [latest, setModel] = useState<RebalanceModel | null>(null);
  /** Goes up when the saved portfolio changed and the plan must be worked out again. */
  const [attempt, setAttempt] = useState(0);
  const planKey = `${mode}:${mode === "Scenario" ? selectedScenario : ""}:${attempt}`;
  /** Null while another choice is still loading, so an old plan cannot be read or confirmed. */
  const model = latest?.key === planKey ? latest : null;
  const [error, setError] = useState<string | null>(null);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  const [liveNarration, setLiveNarration] = useState<string | null>(null);
  const { voiceEnabled, isSpeaking, speak: speakNarration, stop: stopNarration } = useKuberVoice();

  useEffect(() => {
    if (!searchParams.has("source") && !searchParams.has("name")) return;

    const sourceRaw = searchParams.get("source");
    const source = sourceRaw?.toLowerCase().trim() ?? "";
    const namedScenario = scenarioFromQuery(searchParams.get("name"));

    startTransition(() => {
      if (source === "panic") {
        setMode("Panic");
        setExpanded(null);
        return;
      }

      if (source === "scenario") {
        if (namedScenario) setSelectedScenario(namedScenario);
        setMode("Scenario");
        setExpanded(null);
        return;
      }

      if (namedScenario) {
        setSelectedScenario(namedScenario);
        setMode("Scenario");
        setExpanded(null);
      }
    });
  }, [searchParams]);

  useEffect(() => {
    let mounted = true;

    async function init() {
      if (!user?.id) return;

      try {
        const data = await getDashboardData(supabase, user.id);
        const portfolio = mapDashboardToPortfolio(data);
        const userProfile = mapDashboardToUserProfile(data);
        const source = sourceFromMode(mode);

        const baseTarget = portfolio.allocation.target_allocation as Record<string, number>;
        const targetAllocation = resolvePlanTarget(source, selectedScenario, baseTarget);

        const rebalanceResponse = await fetch("/api/engine/rebalance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            portfolio,
            source,
            target: targetAllocation,
            goals: userProfile.goals,
            monthly_savings: userProfile.financial_context.monthly_savings_capacity,
          }),
        });

        if (!rebalanceResponse.ok) {
          throw new Error("Failed to get rebalance recommendation");
        }

        const rebalanceJson = (await rebalanceResponse.json()) as { recommendation: RebalanceRecommendation };
        const recommendation = rebalanceJson.recommendation;

        let scenario: ScenarioResult | null = null;
        if (mode === "Scenario") {
          const scenarioResponse = await fetch("/api/engine/scenario", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              portfolio,
              scenario: selectedScenario,
            }),
          });
          if (!scenarioResponse.ok) {
            throw new Error("Failed to run scenario simulation");
          }
          const scenarioJson = (await scenarioResponse.json()) as { scenario: ScenarioResult };
          scenario = scenarioJson.scenario;
        }

        const beforeTotal = Number(portfolio.summary.total_value ?? 0);
        // Every dollar sold is bought again, except tax and fees. planRebalance checks the same sum on save.
        const afterTotal = beforeTotal - recommendation.tax_cost_usd - recommendation.fees_usd;

        const nextModel: RebalanceModel = {
          key: planKey,
          data,
          recommendation,
          scenario,
          totalBefore: beforeTotal,
          totalAfter: afterTotal,
          beforeData: allocationPieData(recommendation.before_allocation, beforeTotal),
          afterData: allocationPieData(recommendation.after_allocation, afterTotal),
          trades: recommendation.trades,
          goalImpacts: recommendation.goal_impacts,
          monthlySavings: userProfile.financial_context.monthly_savings_capacity,
          taxCost: recommendation.tax_cost_usd,
          fees: recommendation.fees_usd,
          engineSummary: describeRecommendation(recommendation, scenario ?? undefined),
        };

        if (mounted) {
          setModel(nextModel);
          setError(null);
        }
      } catch {
        if (mounted) {
          setError("We could not work out a plan. Please refresh the page.");
          setModel(null);
        }
      }
    }

    void init();
    return () => {
      mounted = false;
    };
  }, [user?.id, mode, selectedScenario, planKey]);

  /** Kuber rewords the engine result. Prepared replies are ignored, because the engine summary is already on screen. */
  useEffect(() => {
    if (!model) return;
    const abort = new AbortController();

    streamNarration(
      { recommendation: model.recommendation, scenario: model.scenario ?? undefined },
      (reply) => {
        if (!abort.signal.aborted) setLiveNarration(reply.fallback ? null : reply.text);
      },
      abort.signal,
    ).catch(() => {
      if (!abort.signal.aborted) setLiveNarration(null);
    });

    return () => {
      abort.abort();
      setLiveNarration(null);
    };
  }, [model]);

  const narrationDisplay = liveNarration ?? model?.engineSummary ?? "";

  const hasTrades = (model?.trades.length ?? 0) > 0;

  async function handleConfirmChanges() {
    if (!model || !hasTrades || committing) return;
    setCommitting(true);
    setCommitError(null);
    try {
      await applyRebalanceCommit(model.data, model.recommendation);
      toast.success("Trades saved", {
        description: "Your portfolio is updated. Heading home…",
      });
      router.push("/home"); // stay disabled: this plan is used up
    } catch (err) {
      setCommitting(false);
      if (err instanceof PortfolioChangedError) setAttempt((n) => n + 1);
      setCommitError(userMessage(err, "Could not save your changes. Please try again."));
    }
  }

  function choose(nextMode: Mode, scenario = selectedScenario) {
    setExpanded(null);
    setError(null);
    setCommitError(null);
    setMode(nextMode);
    setSelectedScenario(scenario);
  }

  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <div className="mx-auto max-w-[1000px]">
        <header className="mb-8">
          <h1 className="mb-6 text-4xl" style={{ color: colors.text, fontFamily: typography.serif }}>
            Rebalance
          </h1>
          <div className="flex flex-wrap gap-3">
            {(["Drift", "Scenario", "Panic"] as const).map((item) => (
              <button
                key={item}
                type="button"
                disabled={committing}
                onClick={() => choose(item)}
                aria-pressed={mode === item}
                style={investiqTabStyle(mode === item)}
              >
                {item}
              </button>
            ))}
          </div>
          {mode === "Scenario" ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {scenarioOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  disabled={committing}
                  onClick={() => choose("Scenario", option.key)}
                  aria-pressed={selectedScenario === option.key}
                  style={{
                    ...investiqFilterChipStyle(selectedScenario === option.key),
                    fontSize: "12px",
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}
          {model?.scenario ? (
            <dl className="mt-6 grid max-w-xl gap-3 sm:grid-cols-3">
              <ScenarioFigure label="Your portfolio today" value={formatUsd(model.totalBefore)} />
              <ScenarioFigure
                label={selectedScenario === "withdraw-20-percent" ? "Left after taking it out" : "If this happened"}
                value={formatUsd(model.scenario.projected_total_value)}
              />
              <ScenarioFigure
                label="Difference"
                value={formatUsd(Math.round(model.scenario.projected_total_value) - Math.round(model.totalBefore))}
              />
            </dl>
          ) : null}
        </header>

        {commitError ? (
          <p role="alert" className="mb-6 text-sm" style={{ color: colors.coral }}>
            {commitError}
          </p>
        ) : null}
        {!model ? (
          <div>
            <p role="status" style={{ color: error ? colors.coral : colors.textMuted }}>
              {error ?? "Working out your plan..."}
            </p>
            {error ? <TryDemoButton className="mt-4" /> : null}
          </div>
        ) : (
        <>
        <section
          className="mb-8 border p-6"
          style={{ borderRadius: radii.xl, borderColor: colors.borderSubtle, backgroundColor: colors.surface }}
        >
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row">
            <div className="flex min-w-0 items-start gap-4">
              <KuberOrb size="sm" className="-mt-2" />
              <p className="leading-relaxed" style={{ color: colors.text }}>
                {narrationDisplay}
              </p>
            </div>
            {voiceEnabled ? (
            <button
              type="button"
              className="shrink-0 rounded-full border px-3 py-2 text-sm font-semibold transition-colors hover:bg-white/[0.04]"
              style={{ borderColor: colors.border, color: colors.accent }}
              onClick={() => {
                if (isSpeaking) {
                  stopNarration();
                  return;
                }
                void speakNarration(narrationDisplay);
              }}
            >
              <span className="flex items-center gap-2">
                <Volume2 className="h-4 w-4" />
                {isSpeaking ? "Stop voice" : "Listen"}
              </span>
            </button>
            ) : null}
          </div>
          {mode !== "Drift" ? (
            <p className="mt-4 text-sm" style={{ color: colors.textMuted }}>
              The plan below starts from your portfolio today. Your long-term plan stays the same, so Rebalance may
              suggest moving back later.
            </p>
          ) : null}
        </section>

        <section className="p-5 sm:p-8" style={investiqCardStyle()}>
          <h2 className="mb-8 text-2xl" style={{ color: colors.text, fontFamily: typography.serif }}>
            Recommended changes
          </h2>

          <div className="mb-12 grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-12">
            <div>
              <div className="mb-6 text-center">
                <div className="mb-2 text-sm" style={{ color: colors.textMuted }}>
                  Before
                </div>
                <div className="text-3xl" style={{ fontFamily: typography.serif }}>
                  {formatUsd(model.totalBefore)}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    animationDuration={800}
                    data={model.beforeData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    dataKey="value"
                  >
                    {model.beforeData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Legend formatter={(value) => <span style={{ color: colors.text }}>{value}</span>} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div>
              <div className="mb-6 text-center">
                <div className="mb-2 text-sm" style={{ color: colors.textMuted }}>
                  After
                </div>
                <div className="text-3xl" style={{ fontFamily: typography.serif }}>
                  {formatUsd(model.totalAfter)}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    animationDuration={900}
                    data={model.afterData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={80}
                    dataKey="value"
                  >
                    {model.afterData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Legend formatter={(value) => <span style={{ color: colors.text }}>{value}</span>} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mb-8 space-y-4">
            {hasTrades ? model.trades.map((trade, idx) => (
              <div
                key={`${trade.action}-${trade.symbol}-${idx}`}
                className="border p-4"
                style={{ borderRadius: radii.lg, borderColor: colors.borderSubtle, backgroundColor: colors.surface }}
              >
                <button
                  type="button"
                  aria-expanded={expanded === idx}
                  onClick={() => setExpanded(expanded === idx ? null : idx)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span style={{ color: colors.text }}>
                    {`Trade ${idx + 1}: ${trade.action === "buy" ? "Buy" : "Sell"} ${formatUsd(trade.amount_usd)} of ${trade.name}`}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 transition-transform ${expanded === idx ? "rotate-180" : ""}`}
                    style={{ color: colors.accent }}
                  />
                </button>
                {expanded === idx ? (
                  <div className="mt-4 border-t pt-4 text-sm" style={{ borderColor: colors.border, color: colors.textMuted }}>
                    <div className="mb-2" style={{ color: colors.text }}>
                      Why this trade:
                    </div>
                    {trade.reason}
                  </div>
                ) : null}
              </div>
            )) : (
              <div
                className="border p-4 text-sm"
                style={{ borderRadius: radii.lg, borderColor: colors.borderSubtle, backgroundColor: colors.surface, color: colors.textMuted }}
              >
                No trade needed right now. Your mix is already close to this plan.
              </div>
            )}
          </div>

          <div className="mb-8 border-t pt-6" style={{ borderColor: colors.border }}>
            <div className="mb-6 space-y-2 text-sm">
              <div className="flex justify-between">
                <span style={{ color: colors.textMuted }}>Tax cost</span>
                <span style={{ color: colors.text }}>{formatUsd(model.taxCost)}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: colors.textMuted }}>Trade fees</span>
                <span style={{ color: colors.text }}>{formatUsd(model.fees)}</span>
              </div>
            </div>
            {model.goalImpacts.length > 0 ? (
              <div className="space-y-4 text-sm">
                {model.goalImpacts.map((impact) => (
                  <div key={impact.goal_id}>
                    <div className="flex justify-between gap-4">
                      <span style={{ color: colors.text }}>{impact.goal_name}</span>
                      <span className="shrink-0" style={{ color: impact.delta_months > 0 ? colors.amber : impact.delta_months < 0 ? colors.green : colors.textMuted }}>
                        {shiftText(impact.delta_months)}
                      </span>
                    </div>
                    <p className="mt-1" style={{ color: colors.textMuted }}>{paceText(impact)}</p>
                  </div>
                ))}
                <p style={{ color: colors.textMuted }}>
                  {assumptionText(model.monthlySavings, model.goalImpacts.some((impact) => impact.delta_months > 0))}
                </p>
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-4">
            <InvestiqButton
              type="button"
              variant="primary"
              disabled={!hasTrades || committing}
              className="min-w-0 flex-1"
              onClick={() => void handleConfirmChanges()}
            >
              {committing ? "Saving..." : "Confirm changes"}
            </InvestiqButton>
            <button
              type="button"
              className="shrink-0 px-3 py-2 text-sm hover:underline"
              style={{ color: colors.textMuted }}
              onClick={() => router.push("/home")}
            >
              Cancel
            </button>
          </div>
          <NoRealTrades className="mt-3" />
        </section>
        </>
        )}
      </div>
    </main>
  );
}

function ScenarioFigure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border px-4 py-3" style={{ borderColor: colors.border, backgroundColor: colors.surface }}>
      <dt className="text-xs" style={{ color: colors.textMuted }}>
        {label}
      </dt>
      <dd className="mt-1 text-lg tabular-nums" style={{ color: colors.text, fontFamily: typography.serif }}>
        {value}
      </dd>
    </div>
  );
}

export default function RebalancePage() {
  return (
    <Suspense
      fallback={
        <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
          <p style={{ color: colors.textMuted }}>Working out your plan…</p>
        </main>
      }
    >
      <RebalancePageContent />
    </Suspense>
  );
}
