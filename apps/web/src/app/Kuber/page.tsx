"use client";

import type { DiscoveryFilters, MatchCandidate } from "@investiq/engine";
import { ChevronDown, Play, Plus, Settings, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { colors, fitScoreColor, radii, typography } from "@investiq/ui/tokens";
import { applyDiscoveryCommit } from "../../lib/applyDiscoveryCommit";
import { maxAdd } from "../../lib/discovery";
import { formatUsd } from "../../lib/format";
import { useDashboard } from "../../lib/useDashboard";
import { PortfolioChangedError, userMessage } from "../../lib/userError";
import {
  investiqButtonStyle,
  investiqFieldStyle,
  investiqFilterChipStyle,
  investiqCardStyle,
  investiqOnAccentSolidCtaStyle,
  investiqOnAccentToolbarStyle,
  investiqTabStyle,
} from "../../lib/investiqUi";
import { mapDashboardToPortfolio, mapDashboardToUserProfile } from "../../lib/engineAdapter";
import { Modal } from "../components/investiq/Modal";
import { AddDialog } from "./AddDialog";
import { ReviewDialog } from "./ReviewDialog";

type Status = "standby" | "running";

type RiskLevel = "low" | "medium" | "high";

type Match = {
  id: string;
  name: string;
  logo: string;
  industry: string;
  size: string;
  location: string;
  score: number;
  why: string[];
};

type BasketLine = { id: string; name: string; logo: string; amount: number };

const INDUSTRY_OPTIONS: { label: string; slug: string }[] = [
  { label: "Tech", slug: "technology" },
  { label: "Finance", slug: "financials" },
  { label: "Healthcare", slug: "healthcare" },
  { label: "Energy", slug: "energy" },
  { label: "Consumer", slug: "consumer" },
  { label: "Farming", slug: "agriculture" },
  { label: "Infrastructure", slug: "infrastructure" },
  { label: "Industrials", slug: "industrials" },
  { label: "Bonds", slug: "fixed_income" },
  { label: "Commodities", slug: "commodities" },
  { label: "Cash funds", slug: "money_market" },
];

type SizeSlug = "small" | "medium" | "large";
const SIZE_OPTIONS: { label: string; slug: SizeSlug }[] = [
  { label: "Small growing", slug: "small" },
  { label: "Medium growing", slug: "medium" },
  { label: "Big established", slug: "large" },
];

const GEO_OPTIONS: { label: string; slug: "domestic" | "international" }[] = [
  { label: "Domestic", slug: "domestic" },
  { label: "International", slug: "international" },
];

const ASSET_OPTIONS: { label: string; slug: "equity" | "debt" | "gold" | "cash" }[] = [
  { label: "Stocks", slug: "equity" },
  { label: "Bonds", slug: "debt" },
  { label: "Gold", slug: "gold" },
  { label: "Cash", slug: "cash" },
];

const KEYWORD_OPTIONS = [
  { label: "Quality", slug: "quality" },
  { label: "Defensive", slug: "defensive" },
  { label: "Diversified", slug: "diversified" },
];

function toDisplaySize(value: string): string {
  if (value === "large") return "Big established";
  if (value === "medium") return "Medium growing";
  return "Small growing";
}

function toTitleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function toggleSetMember<T extends string>(set: Set<T>, key: T): Set<T> {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

function buildFiltersForApi(input: {
  budget: number;
  cap: number;
  risk: RiskLevel;
  industries: Set<string>;
  sizes: Set<SizeSlug>;
  geo: Set<"domestic" | "international">;
  assets: Set<"equity" | "debt" | "gold" | "cash">;
  keywords: Set<string>;
}): DiscoveryFilters {
  return {
    money_to_invest: input.budget,
    per_position_cap: input.cap,
    industries: [...input.industries],
    sizes: input.sizes.size ? [...input.sizes] : [],
    risk: input.risk,
    asset_classes: input.assets.size ? [...input.assets] : [],
    geography: input.geo.size ? [...input.geo] : [],
    keywords: [...input.keywords],
  };
}

/** Kept while the tab is open, so opening a match and coming back does not lose the search or the basket. */
let lastSearch: { status: Status; matches: Match[]; basket: BasketLine[]; budget: number | null; capInput: number | null } = {
  status: "standby",
  matches: [],
  basket: [],
  budget: null,
  capInput: null,
};

export default function KuberPage() {
  const { userId, data, failed, reload } = useDashboard();
  const router = useRouter();
  const [status, setStatus] = useState<Status>(lastSearch.status);
  const [showFilters, setShowFilters] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [basket, setBasket] = useState<BasketLine[]>(lastSearch.basket);
  /** Null until the user types an amount; until then we suggest one month of savings. */
  const [budgetInput, setBudgetInput] = useState<number | null>(lastSearch.budget);
  const [capInput, setCapInput] = useState<number | null>(lastSearch.capInput);
  const [matches, setMatches] = useState<Match[]>(lastSearch.matches);
  const [matchesLoading, setMatchesLoading] = useState(false);
  const [matchesFailed, setMatchesFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [adding, setAdding] = useState<Match | null>(null);
  const [reviewing, setReviewing] = useState(false);

  const savings = Number(data?.profile.financial_context.monthly_savings_capacity ?? 0);
  const budget = budgetInput ?? Math.round(savings > 0 ? savings : 500);
  const cap = capInput ?? Math.max(1, Math.round(budget * 0.25));
  const filterError =
    !Number.isFinite(budget) || budget <= 0
      ? "Enter an amount above $0."
      : !Number.isFinite(cap) || cap <= 0
        ? "Enter a limit above $0."
        : null;
  const lines = basket.map((item) => ({ symbol: item.id, amount_usd: item.amount }));

  const [selectedIndustries, setSelectedIndustries] = useState(() => new Set<string>());
  const [selectedSizes, setSelectedSizes] = useState(
    () => new Set<SizeSlug>(["small", "medium", "large"]),
  );
  const [selectedGeo, setSelectedGeo] = useState(
    () => new Set<"domestic" | "international">(["domestic", "international"]),
  );
  const [selectedAssets, setSelectedAssets] = useState(
    () => new Set<"equity" | "debt" | "gold" | "cash">(["equity", "debt", "gold", "cash"]),
  );
  const [selectedKeywords, setSelectedKeywords] = useState(
    () => new Set<string>(["defensive", "diversified", "quality"]),
  );
  const [riskMode, setRiskMode] = useState<"profile" | RiskLevel>("profile");

  useEffect(() => {
    lastSearch = { status, matches, basket, budget: budgetInput, capInput };
  }, [status, matches, basket, budgetInput, capInput]);

  async function startDiscovery() {
    if (!data) return;
    if (filterError) {
      setShowFilters(true);
      return;
    }
    setShowFilters(false);
    setStatus("running");
    setMatchesLoading(true);
    setMatchesFailed(false);

    try {
      const portfolio = mapDashboardToPortfolio(data);
      const userProfile = mapDashboardToUserProfile(data);
      const risk: RiskLevel =
        riskMode === "profile" ? userProfile.risk_profile.risk_tolerance : riskMode;

      const filters = buildFiltersForApi({
        budget,
        cap,
        risk,
        industries: selectedIndustries,
        sizes: selectedSizes,
        geo: selectedGeo,
        assets: selectedAssets,
        keywords: selectedKeywords,
      });

      const response = await fetch("/api/engine/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filters,
          userProfile,
          portfolio,
        }),
      });

      if (!response.ok) {
        throw new Error("matches");
      }

      const json = (await response.json()) as { matches: MatchCandidate[] };
      const mapped = json.matches.map((match) => ({
        id: match.symbol,
        name: match.name,
        logo: match.logo,
        industry: toTitleCase(match.industry),
        size: toDisplaySize(match.size),
        location: toTitleCase(match.location),
        score: match.match_score,
        why: match.why_match,
      }));
      setMatches(mapped);
    } catch {
      setMatchesFailed(true);
      setMatches([]);
    } finally {
      setMatchesLoading(false);
    }
  }

  async function confirmDiscovery() {
    if (!data || lines.length === 0) return;
    setConfirming(true);
    try {
      await applyDiscoveryCommit(data, lines);
      toast.success("Added to your portfolio.", { description: "Your new holdings are on the Current page." });
      setReviewing(false);
      setBasket([]);
      setMatches([]);
      setStatus("standby");
      router.push("/home");
    } catch (error) {
      if (error instanceof PortfolioChangedError) await reload(); // the basket stays, with fresh numbers
      toast.error(userMessage(error, "Could not save your basket. Please try again."));
    } finally {
      setConfirming(false);
    }
  }

  function addToBasket(match: Match, amount: number) {
    setBasket((previous) => {
      const owned = previous.find((item) => item.id === match.id);
      if (owned) return previous.map((item) => (item === owned ? { ...item, amount: item.amount + amount } : item));
      return [...previous, { id: match.id, name: match.name, logo: match.logo, amount }];
    });
    setAdding(null);
  }

  const used = basket.reduce((sum, item) => sum + item.amount, 0);
  const remaining = Math.max(0, budget - used);

  if (!data || !userId) {
    return (
      <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
        <p style={{ color: failed ? colors.coral : colors.textMuted }}>
          {failed ? "We could not load your portfolio. Please refresh the page." : "Loading..."}
        </p>
      </main>
    );
  }

  const firstName = data.profile.name.split(/\s+/)[0] || "there";
  const equityShare = Math.round(mapDashboardToPortfolio(data).allocation.by_asset_class.equity ?? 0);

  return (
    <main className="min-h-screen md:ml-60">
      <div
        className="sticky top-[61px] z-30 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-3 sm:px-6 md:top-0 md:px-8"
        style={{
          backgroundColor: status === "standby" ? colors.surfaceElevated : colors.accent,
          borderColor: colors.border,
        }}
      >
        <div className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
          <div className="flex flex-wrap items-center gap-x-3">
            <span className="text-sm font-semibold" style={{ color: status === "standby" ? colors.text : colors.onAccent }}>
              {status === "standby" ? "Ready" : "Your search"}
            </span>
            {status === "standby" ? (
              <span className="text-sm" style={{ color: colors.textMuted }}>
                · Choose your filters to start
              </span>
            ) : (
              <span className="text-sm" style={{ color: `${colors.onAccent}e6` }}>
                · {basket.length} holding{basket.length === 1 ? "" : "s"} in basket · {formatUsd(used)} of {formatUsd(budget)} used · {formatUsd(remaining)} left
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters(true)}
            className="flex items-center gap-2"
            style={status === "standby" ? investiqButtonStyle("secondary", { size: "sm" }) : investiqOnAccentToolbarStyle()}
          >
            <Settings className="h-4 w-4" />
            Filters
          </button>
          <button
            type="button"
            onClick={() => void startDiscovery()}
            disabled={matchesLoading}
            className="flex items-center gap-2 disabled:opacity-50"
            style={status === "standby" ? investiqButtonStyle("primary", { size: "sm" }) : investiqOnAccentSolidCtaStyle()}
          >
            <Play className="h-4 w-4" />
            Start
          </button>
        </div>
      </div>

      <p className="mx-4 mt-4 text-xs sm:mx-6 md:mx-8" style={{ color: colors.textMuted }}>
        The investments on this page are made up for the demo. They are ranked by fixed rules, not by AI.
      </p>

      <div className="flex flex-col gap-8 px-4 py-8 sm:px-6 md:px-8 lg:flex-row">
        <section className="w-full lg:w-[40%]">
          {basket.length === 0 ? (
            <div className="p-8" style={investiqCardStyle()}>
              <h2 className="mb-4 text-2xl" style={{ color: colors.text, fontFamily: typography.serif }}>
                Hi {firstName}. Let&apos;s find new investments.
              </h2>
              <p className="mb-6 text-sm" style={{ color: colors.textMuted }}>
                About {equityShare}% of your portfolio is in stocks today. Tell Kuber how much you want to invest and what you
                like, then add the matches you want to a basket. Nothing is saved until you confirm.
              </p>
              <button type="button" onClick={() => setShowFilters(true)} className="w-full" style={investiqButtonStyle("primary", { fullWidth: true })}>
                Open filters
              </button>
            </div>
          ) : (
            <div className="p-6 lg:sticky lg:top-24" style={investiqCardStyle()}>
              <h3 className="mb-4 text-lg" style={{ color: colors.text }}>
                Holdings in your basket
              </h3>
              <div className="mb-6 space-y-3">
                {basket.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 p-3"
                    style={{ borderRadius: radii.md, backgroundColor: colors.surface, border: `1px solid ${colors.borderSubtle}` }}
                  >
                    <div
                      className="flex h-8 w-8 items-center justify-center text-xs"
                      style={{ borderRadius: radii.pill, backgroundColor: colors.surfaceElevated }}
                    >
                      {item.logo}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm" style={{ color: colors.text }}>
                        {item.name}
                      </div>
                      <div className="text-xs" style={{ color: colors.textMuted }}>
                        {formatUsd(item.amount)}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      className="rounded-full p-2"
                      onClick={() => setBasket(basket.filter((other) => other.id !== item.id))}
                    >
                      <X className="h-4 w-4" style={{ color: colors.textMuted }} />
                    </button>
                  </div>
                ))}
              </div>
              <p className="mb-4 text-sm" style={{ color: colors.textMuted }}>
                {formatUsd(used)} of your {formatUsd(budget)} budget
              </p>
              <button
                type="button"
                className="w-full"
                style={investiqButtonStyle("primary", { fullWidth: true })}
                onClick={() => setReviewing(true)}
              >
                Review &amp; Confirm
              </button>
            </div>
          )}
        </section>

        <section className="w-full lg:w-[60%]">
          <h3 className="mb-6 text-xl" style={{ color: colors.text }}>
            Top matches
          </h3>
          {status === "standby" ? (
            <div className="py-20 text-center" style={{ color: colors.textMuted }}>
              Your matches will appear here.
            </div>
          ) : matchesLoading ? (
            <div className="py-20 text-center" style={{ color: colors.textMuted }}>
              Finding matches…
            </div>
          ) : matchesFailed ? (
            <div className="py-20 text-center" style={{ color: colors.coral }}>
              We could not get your matches. Please try again.
            </div>
          ) : matches.length === 0 ? (
            <div className="py-20 text-center" style={{ color: colors.textMuted }}>
              Nothing matches these filters. Try fewer of them.
            </div>
          ) : (
            <div className="space-y-6">
              {matches.map((match) => (
                <article key={match.id} className="p-6" style={investiqCardStyle()}>
                  <Link
                    href={`/Kuber/preview/${encodeURIComponent(match.id)}?score=${match.score}`}
                    className="mb-4 flex items-start justify-between gap-4 rounded-xl outline-none transition hover:brightness-[1.08] focus-visible:ring-2 focus-visible:ring-[var(--investiq-accent)]/40"
                    style={{ color: "inherit", textDecoration: "none" }}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-4">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center text-sm"
                        style={{ borderRadius: radii.pill, backgroundColor: colors.surfaceElevated }}
                      >
                        {match.logo}
                      </div>
                      <div className="min-w-0">
                        <h4 className="mb-1 text-xl" style={{ color: colors.text, fontFamily: typography.serif }}>
                          {match.name}
                        </h4>
                        <div className="text-sm" style={{ color: colors.textMuted }}>
                          {match.industry} · {match.size} · {match.location}
                        </div>
                        <div className="mt-2 text-xs" style={{ color: colors.accent }}>
                          See details →
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 rounded-full px-3 py-1 text-sm" style={{ color: fitScoreColor(match.score), backgroundColor: `${fitScoreColor(match.score)}22` }}>
                      {match.score}% match
                    </div>
                  </Link>

                  <button
                    type="button"
                    aria-expanded={expanded === match.id}
                    onClick={() => setExpanded(expanded === match.id ? null : match.id)}
                    className="mb-3 flex items-center gap-1 text-sm"
                    style={{ color: colors.accent }}
                  >
                    Why this match
                    <ChevronDown className={`h-4 w-4 transition-transform ${expanded === match.id ? "rotate-180" : ""}`} />
                  </button>

                  {expanded === match.id ? (
                    <ul className="mb-4 space-y-1 pl-4 text-sm" style={{ color: colors.textMuted }}>
                      {match.why.map((reason) => (
                        <li key={reason}>• {reason}</li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={maxAdd(budget, cap, lines, match.id) < 1}
                      aria-label={`Add ${match.name}`}
                      onClick={() => setAdding(match)}
                      className="flex items-center gap-1 disabled:opacity-50"
                      style={investiqButtonStyle("primary", { size: "sm" })}
                    >
                      <Plus className="h-4 w-4" />
                      {maxAdd(budget, cap, lines, match.id) < 1 ? "Limit reached" : "Add"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {adding ? (
        <AddDialog
          data={data}
          basket={lines}
          symbol={adding.id}
          name={adding.name}
          max={maxAdd(budget, cap, lines, adding.id)}
          remaining={remaining}
          onAdd={(amount) => addToBasket(adding, amount)}
          onClose={() => setAdding(null)}
        />
      ) : null}

      {reviewing && lines.length > 0 ? (
        <ReviewDialog
          data={data}
          basket={lines}
          saving={confirming}
          onConfirm={() => void confirmDiscovery()}
          onClose={() => setReviewing(false)}
        />
      ) : null}

      {showFilters ? (
        <Modal
          side
          title="Filters"
          onClose={() => setShowFilters(false)}
          footer={
            <>
              <button type="button" onClick={() => setShowFilters(false)} style={investiqButtonStyle("ghost", { size: "sm" })}>
                Cancel
              </button>
              <button
                type="button"
                disabled={filterError !== null}
                className="disabled:opacity-50"
                onClick={() => void startDiscovery()}
                style={investiqButtonStyle("primary")}
              >
                Apply &amp; Start
              </button>
            </>
          }
        >
            <div className="space-y-8">
              <div>
                <label htmlFor="filter-budget" className="mb-2 block text-sm" style={{ color: colors.text }}>
                  Money to invest ($)
                </label>
                <input
                  id="filter-budget"
                  type="number"
                  min={1}
                  max={200000}
                  value={Number.isFinite(budget) ? budget : ""}
                  onChange={(event) => setBudgetInput(event.target.valueAsNumber)}
                  style={investiqFieldStyle()}
                />
                <label htmlFor="filter-cap" className="mt-4 mb-2 block text-sm" style={{ color: colors.text }}>
                  Most to put in one holding ($)
                </label>
                <input
                  id="filter-cap"
                  type="number"
                  min={1}
                  value={Number.isFinite(cap) ? cap : ""}
                  onChange={(event) => setCapInput(event.target.valueAsNumber)}
                  style={investiqFieldStyle()}
                />
                <p className="mt-2 text-xs" style={{ color: filterError ? colors.coral : colors.textMuted }}>
                  {filterError ?? "We suggest a quarter of your money, so you do not rely on one pick."}
                </p>
              </div>

              <div>
                <p className="mb-3 text-sm" style={{ color: colors.text }}>
                  How much risk is okay?
                </p>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["profile", "Match my profile"] as const,
                      ["low", "Cautious"] as const,
                      ["medium", "Balanced"] as const,
                      ["high", "Bold"] as const,
                    ]
                  ).map(([key, label]) => {
                    const active = riskMode === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          key === "profile" ? setRiskMode("profile") : setRiskMode(key as RiskLevel)
                        }
                        aria-pressed={active}
                        style={investiqTabStyle(active)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-3 text-sm" style={{ color: colors.text }}>
                  Industries (leave empty for all)
                </p>
                <div className="flex flex-wrap gap-2">
                  {INDUSTRY_OPTIONS.map(({ label, slug }) => {
                    const active = selectedIndustries.has(slug);
                    return (
                      <button
                        key={slug}
                        type="button"
                        onClick={() => setSelectedIndustries(toggleSetMember(selectedIndustries, slug))}
                        aria-pressed={active}
                        style={investiqFilterChipStyle(active)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-3 text-sm" style={{ color: colors.text }}>
                  Company size
                </p>
                <div className="flex flex-wrap gap-2">
                  {SIZE_OPTIONS.map(({ label, slug }) => {
                    const active = selectedSizes.has(slug);
                    return (
                      <button
                        key={slug}
                        type="button"
                        onClick={() => setSelectedSizes(toggleSetMember(selectedSizes, slug))}
                        aria-pressed={active}
                        style={investiqFilterChipStyle(active)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-3 text-sm" style={{ color: colors.text }}>
                  Where
                </p>
                <div className="flex flex-wrap gap-2">
                  {GEO_OPTIONS.map(({ label, slug }) => {
                    const active = selectedGeo.has(slug);
                    return (
                      <button key={slug} type="button" onClick={() => setSelectedGeo(toggleSetMember(selectedGeo, slug))} aria-pressed={active} style={investiqFilterChipStyle(active)}>
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-3 text-sm" style={{ color: colors.text }}>
                  Types of investment
                </p>
                <div className="flex flex-wrap gap-2">
                  {ASSET_OPTIONS.map(({ label, slug }) => {
                    const active = selectedAssets.has(slug);
                    return (
                      <button
                        key={slug}
                        type="button"
                        onClick={() => setSelectedAssets(toggleSetMember(selectedAssets, slug))}
                        aria-pressed={active}
                        style={investiqFilterChipStyle(active)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-3 text-sm" style={{ color: colors.text }}>
                  Themes
                </p>
                <div className="flex flex-wrap gap-2">
                  {KEYWORD_OPTIONS.map(({ label, slug }) => {
                    const active = selectedKeywords.has(slug);
                    return (
                      <button
                        key={slug}
                        type="button"
                        onClick={() => setSelectedKeywords(toggleSetMember(selectedKeywords, slug))}
                        aria-pressed={active}
                        style={investiqFilterChipStyle(active)}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
        </Modal>
      ) : null}
    </main>
  );
}
