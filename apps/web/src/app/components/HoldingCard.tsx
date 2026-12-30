"use client";

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { Holding } from "@investiq/data";
import { colors, fitScoreColor, typography } from "@investiq/ui/tokens";
import { formatUsd } from "../../lib/format";
import { sizeLabel } from "../../lib/holdingInsights";
import { investiqCardStyle } from "../../lib/investiqUi";

function initials(name: string): string {
  return name
    .split(" ")
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

/** The whole card opens the holding. "Ask Kuber" sits above that link, so both work with a mouse and a keyboard. */
export function HoldingCard({ holding, fitScore }: { holding: Holding; fitScore: number }) {
  const { symbol, name } = holding;
  const fitColor = fitScoreColor(fitScore);
  const type = sizeLabel(holding.subcategory);
  const cardSurface = investiqCardStyle();
  const needsAttention = fitScore < 80;

  return (
    <article
      className="relative p-6 transition-[filter] duration-200 hover:brightness-110"
      style={{
        ...cardSurface,
        ...(needsAttention
          ? {
              border: `1px solid color-mix(in srgb, ${fitColor} 45%, ${colors.cardBorder})`,
              boxShadow: `${cardSurface.boxShadow}, 0 0 24px color-mix(in srgb, ${fitColor} 12%, transparent)`,
            }
          : {}),
      }}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div
            aria-hidden
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm"
            style={{ backgroundColor: colors.surfaceElevated, color: colors.text }}
          >
            {initials(name)}
          </div>
          <div className="min-w-0">
            <h3 className="mb-1 truncate" title={name}>
              <Link
                href={`/current/${encodeURIComponent(symbol)}`}
                className="no-underline after:absolute after:inset-0 after:content-['']"
                style={{ color: colors.text }}
              >
                {name}
              </Link>
            </h3>
            <div className="truncate text-sm" style={{ color: colors.textMuted }}>
              {type}
            </div>
          </div>
        </div>
        <div
          className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold"
          style={{
            backgroundColor: `color-mix(in srgb, ${fitColor} 18%, ${colors.surface})`,
            border: `1px solid color-mix(in srgb, ${fitColor} 30%, ${colors.border})`,
            color: fitColor,
          }}
        >
          {fitScore}% fit
        </div>
      </div>

      <div className="mb-3">
        <div className="text-2xl" style={{ fontFamily: typography.serif, color: colors.text }}>
          {formatUsd(holding.current_value)}
        </div>
        <div className="mt-1 text-sm" style={{ color: colors.textMuted }}>
          {holding.weight_in_portfolio.toFixed(1).replace(/\.0$/, "")}% of portfolio
        </div>
      </div>

      <button
        type="button"
        aria-label={`Ask Kuber about ${name}`}
        className="relative z-10 flex items-center gap-1 text-sm underline-offset-4 hover:underline"
        style={{ color: colors.accent }}
        onClick={() =>
          window.dispatchEvent(new CustomEvent("investiq:open-kuber", { detail: { prompt: `Tell me about ${name}` } }))
        }
      >
        <MessageCircle className="h-4 w-4" aria-hidden />
        Ask Kuber
      </button>
    </article>
  );
}
