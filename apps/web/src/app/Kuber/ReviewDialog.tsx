"use client";

import { NoRealTrades } from "../components/DemoNotice";
import { Cell, Pie, PieChart } from "recharts";
import { colors } from "@investiq/ui/tokens";
import type { DiscoveryBasketLine } from "../../lib/applyDiscoveryCommit";
import { ASSET_KEYS, ASSET_NAMES, previewBasket, type AssetKey } from "../../lib/discovery";
import { formatUsd } from "../../lib/format";
import type { SupabaseDashboardData } from "../../lib/supabaseData";
import { InvestiqButton } from "../components/investiq/InvestiqButton";
import { Modal } from "../components/investiq/Modal";

const slices: Record<AssetKey, string> = {
  equity: colors.accent,
  debt: colors.green,
  gold: colors.amber,
  cash: colors.textMuted,
};

export function ReviewDialog({
  data,
  basket,
  saving,
  onConfirm,
  onClose,
}: {
  data: SupabaseDashboardData;
  basket: DiscoveryBasketLine[];
  saving: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const { before, after, totalAfter, industries, hint } = previewBasket(data, basket);
  const total = basket.reduce((sum, line) => sum + line.amount_usd, 0);

  return (
    <Modal
      title="Review your basket"
      onClose={onClose}
      footer={
        <>
          <InvestiqButton variant="ghost" disabled={saving} onClick={onClose}>
            Cancel
          </InvestiqButton>
          <InvestiqButton disabled={saving} onClick={onConfirm}>
            {saving ? "Saving…" : "Confirm"}
          </InvestiqButton>
        </>
      }
    >
      <p className="text-sm" style={{ color: colors.textMuted }}>
        You are adding {formatUsd(total)}. Your portfolio would be worth {formatUsd(totalAfter)}, split like this:
      </p>
      <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
        <div className="h-[150px] w-[150px] shrink-0" aria-hidden>
            <PieChart width={150} height={150}>
              <Pie
                data={ASSET_KEYS.map((key) => ({ name: ASSET_NAMES[key], value: after[key], key }))}
                dataKey="value"
                innerRadius={45}
                outerRadius={68}
                stroke="none"
                isAnimationActive={false}
              >
                {ASSET_KEYS.map((key) => (
                  <Cell key={key} fill={slices[key]} />
                ))}
              </Pie>
            </PieChart>
        </div>
        <ul className="w-full space-y-2 text-sm">
          {ASSET_KEYS.map((key) => (
            <li key={key} className="flex items-center gap-2">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: slices[key] }} />
              <span className="flex-1">{ASSET_NAMES[key]}</span>
              <span style={{ color: colors.textMuted }}>{before[key].toFixed(1)}% now</span>
              <span className="w-16 text-right">{after[key].toFixed(1)}%</span>
            </li>
          ))}
        </ul>
      </div>
      <h3 className="mt-6 text-sm" style={{ color: colors.textMuted }}>
        Where the new money goes
      </h3>
      <p className="mt-1 text-sm">{industries.map(({ name, percent }) => `${percent}% ${name}`).join(", ")}</p>
      <h3 className="mt-5 text-sm" style={{ color: colors.textMuted }}>
        What to look at next
      </h3>
      <p className="mt-1 text-sm">{hint}</p>
      <p className="mt-5 text-xs" style={{ color: colors.textMuted }}>
        These are made-up investments. Confirming updates your InvestIQ portfolio and does not buy anything.
      </p>
      <NoRealTrades className="mt-4" />
    </Modal>
  );
}
