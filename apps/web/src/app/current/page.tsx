"use client";

import { useState } from "react";
import type { Holding } from "@investiq/data";
import { computeFitScore, explainStockFit } from "@investiq/engine";
import { colors, typography } from "@investiq/ui/tokens";
import { mapDashboardToPortfolio, mapDashboardToUserProfile } from "../../lib/engineAdapter";
import { investiqTabStyle } from "../../lib/investiqUi";
import { LoadStatus } from "../components/LoadStatus";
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

  const stockNote = profile ? explainStockFit(holdings, profile) : null;

  return (
    <main className="px-4 py-10 sm:px-6 md:ml-60 md:px-8 md:py-12">
      <h1 className="mb-3 text-4xl" style={{ color: colors.text, fontFamily: typography.serif }}>
        Your holdings
      </h1>
      <p className="mb-8 max-w-[720px] text-sm leading-relaxed" style={{ color: colors.textMuted }}>
        The fit score shows how well each holding suits your risk level and goals. 80 or more is a strong fit, 70 to 79 is
        good, and lower is worth a look. {stockNote}
      </p>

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

      {!profile ? (
        <LoadStatus failed={failed} what="your holdings" loading="Loading your holdings..." />
      ) : shown.length === 0 ? (
        <p className="text-sm" style={{ color: colors.textMuted }}>
          You do not own any of these yet.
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
