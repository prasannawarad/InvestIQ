"use client";

import { useState } from "react";
import type { Holding } from "@investiq/data";
import { computeFitScore } from "@investiq/engine";
import { colors, typography } from "@investiq/ui/tokens";
import { mapDashboardToPortfolio, mapDashboardToUserProfile } from "../../lib/engineAdapter";
import { investiqTabStyle } from "../../lib/investiqUi";
import { useDashboard } from "../../lib/useDashboard";
import { HoldingCard } from "../components/HoldingCard";

const filters = ["All", "Stocks", "Funds", "Bonds", "Gold"] as const;
type Filter = (typeof filters)[number];

/** Money market funds are cash, but people look for them under Funds. */
function bucketOf(holding: Holding): Filter {
  if (holding.asset_class === "debt") return "Bonds";
  if (holding.asset_class === "gold") return "Gold";
  if (holding.asset_class === "cash" || /\b(fund|etf)\b/i.test(holding.name)) return "Funds";
  return "Stocks";
}

export default function CurrentPage() {
  const { data, failed } = useDashboard();
  const [filter, setFilter] = useState<Filter>("All");

  const profile = data ? mapDashboardToUserProfile(data) : null;
  const holdings = data ? mapDashboardToPortfolio(data).holdings : [];
  const shown = holdings.filter((holding) => filter === "All" || bucketOf(holding) === filter);

  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <h1 className="mb-8 text-4xl" style={{ color: colors.text, fontFamily: typography.serif }}>
        Your holdings
      </h1>

      <div className="mb-8 flex flex-wrap gap-3">
        {filters.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
            style={investiqTabStyle(filter === item)}
          >
            {item}
          </button>
        ))}
      </div>

      {!profile || shown.length === 0 ? (
        <p className="text-sm" style={{ color: failed ? colors.coral : colors.textMuted }}>
          {failed
            ? "We could not load your holdings. Please refresh the page."
            : profile
              ? "You do not own any of these yet."
              : "Loading your holdings..."}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((holding) => (
            <HoldingCard key={holding.symbol} holding={holding} fitScore={computeFitScore(holding, profile)} />
          ))}
        </div>
      )}
    </main>
  );
}
